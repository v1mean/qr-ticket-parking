import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import type {
  ParkingSession,
  PricingSnapshot,
  Payment,
  PaymentMethod,
  CurrencyCode,
  PricingType,
  VehicleType,
} from '@/types';

export interface FeeCalculationResult {
  duration_minutes: number;
  billable_hours: number;
  calculated_fee: number;
  currency: CurrencyCode;
  pricing_type: PricingType;
}

export interface CodeLookupResult {
  found: boolean;
  locked_out: boolean;
  failed_attempts?: number;
  message?: string;
  session?: ParkingSession;
  location_name?: string;
  fee_calculation?: FeeCalculationResult;
}

export interface RecoverableSessionItem {
  session: ParkingSession;
  location_name: string;
  fee_calculation: FeeCalculationResult;
}

export interface CheckoutCompletionResult {
  session: ParkingSession;
  payment: Payment;
  fee_calculation: FeeCalculationResult;
}

/**
 * Authoritative fee calculation from historical pricing_snapshot (Section 9.7)
 */
export function calculateFeeFromSnapshot(
  snapshot: PricingSnapshot,
  entryTimeIso: string,
  exitTimeIso: string = new Date().toISOString()
): FeeCalculationResult {
  const entryMs = new Date(entryTimeIso).getTime();
  const exitMs = new Date(exitTimeIso).getTime();
  const rawSeconds = Math.max((exitMs - entryMs) / 1000, 60);
  const durationMinutes = Math.ceil(rawSeconds / 60);

  const pricingType = snapshot.pricing_type || 'free';
  const basePrice = Number(snapshot.base_price || 0);
  const addHourPrice =
    snapshot.additional_hour_price !== null &&
    snapshot.additional_hour_price !== undefined
      ? Number(snapshot.additional_hour_price)
      : basePrice;
  const maxDaily =
    snapshot.maximum_daily_price !== null &&
    snapshot.maximum_daily_price !== undefined
      ? Number(snapshot.maximum_daily_price)
      : null;
  const rounding = snapshot.rounding_method || 'ceil_hour';
  const currency = snapshot.currency || 'USD';

  let fee = 0;
  let billableHours = Math.round((durationMinutes / 60) * 100) / 100;

  if (pricingType === 'free' || basePrice <= 0) {
    fee = 0;
  } else if (pricingType === 'fixed') {
    fee = basePrice;
  } else if (pricingType === 'daily') {
    const days = Math.max(Math.ceil(durationMinutes / 1440), 1);
    fee = basePrice * days;
  } else {
    let roundedMinutes = durationMinutes;
    if (rounding === 'ceil_15min') {
      roundedMinutes = Math.ceil(durationMinutes / 15) * 15;
    } else if (rounding === 'ceil_30min') {
      roundedMinutes = Math.ceil(durationMinutes / 30) * 30;
    } else if (rounding === 'ceil_hour') {
      roundedMinutes = Math.ceil(durationMinutes / 60) * 60;
    }
    billableHours = Math.max(Math.round((roundedMinutes / 60) * 100) / 100, 1);

    if (billableHours <= 1) {
      fee = basePrice;
    } else {
      fee = basePrice + (billableHours - 1) * addHourPrice;
    }
  }

  if (maxDaily !== null && maxDaily > 0 && fee > maxDaily) {
    fee = maxDaily;
  }

  return {
    duration_minutes: durationMinutes,
    billable_hours: billableHours,
    calculated_fee: Math.round(fee * 100) / 100,
    currency,
    pricing_type: pricingType,
  };
}

export const checkoutService = {
  async lookupParkingCode(
    businessId: string,
    parkingCode: string
  ): Promise<CodeLookupResult> {
    const cleanCode = parkingCode.trim();

    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      if (state.business && state.business.status !== 'active') {
        throw new Error('Business is currently suspended by Platform Administrator.');
      }
      const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
      const recentFailures = state.lookupAttempts.filter(
        (a) =>
          !a.was_successful && new Date(a.attempted_at).getTime() > fiveMinsAgo
      ).length;

      if (recentFailures >= 5) {
        return {
          found: false,
          locked_out: true,
          failed_attempts: recentFailures,
          message:
            'Too many failed code lookup attempts. Temporary lockout active (5 minutes).',
        };
      }

      const session = state.sessions.find(
        (s) =>
          s.business_id === businessId &&
          s.parking_code === cleanCode &&
          s.status === 'active'
      );

      if (!session) {
        state.lookupAttempts.unshift({
          attempted_code: cleanCode,
          was_successful: false,
          attempted_at: new Date().toISOString(),
        });
        savePreviewState(state);

        return {
          found: false,
          locked_out: recentFailures + 1 >= 5,
          failed_attempts: recentFailures + 1,
          message: 'No active parking session found for this 6-digit code.',
        };
      }

      state.lookupAttempts.unshift({
        attempted_code: cleanCode,
        was_successful: true,
        attempted_at: new Date().toISOString(),
      });
      savePreviewState(state);

      const loc = state.locations.find((l) => l.id === session.location_id);
      const feeCalc = calculateFeeFromSnapshot(
        session.pricing_snapshot,
        session.entry_time
      );

      return {
        found: true,
        locked_out: false,
        session,
        location_name: loc?.name || 'Main Entrance',
        fee_calculation: feeCalc,
      };
    }

    const { data, error } = await supabase.rpc('lookup_parking_code', {
      p_business_id: businessId,
      p_parking_code: cleanCode,
    });
    if (error) throw error;
    return data as CodeLookupResult;
  },

  async searchRecoverableSessions(params: {
    businessId: string;
    vehicleType?: VehicleType | '';
    entryDate?: string;
    approxHour?: number | '';
    locationId?: string;
  }): Promise<RecoverableSessionItem[]> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const locMap = new Map(state.locations.map((l) => [l.id, l.name]));

      return state.sessions
        .filter((s) => {
          if (s.business_id !== params.businessId || s.status !== 'active') {
            return false;
          }
          if (params.vehicleType && s.vehicle_type !== params.vehicleType) {
            return false;
          }
          if (params.locationId && s.location_id !== params.locationId) {
            return false;
          }
          if (params.entryDate) {
            const sessionDate = new Date(s.entry_time)
              .toISOString()
              .slice(0, 10);
            if (sessionDate !== params.entryDate) return false;
          }
          if (params.approxHour !== undefined && params.approxHour !== '') {
            const entryHour = new Date(s.entry_time).getHours();
            if (Math.abs(entryHour - Number(params.approxHour)) > 2) {
              return false;
            }
          }
          return true;
        })
        .map((session) => ({
          session,
          location_name: locMap.get(session.location_id) || 'Main Entrance',
          fee_calculation: calculateFeeFromSnapshot(
            session.pricing_snapshot,
            session.entry_time
          ),
        }));
    }

    const { data, error } = await supabase.rpc('search_recoverable_sessions', {
      p_business_id: params.businessId,
      p_vehicle_type: params.vehicleType || null,
      p_entry_date: params.entryDate || null,
      p_approx_hour:
        params.approxHour !== undefined && params.approxHour !== ''
          ? Number(params.approxHour)
          : null,
      p_location_id: params.locationId || null,
    });
    if (error) throw error;
    return (data || []) as RecoverableSessionItem[];
  },

  async completeParkingCheckout(params: {
    sessionId: string;
    paymentMethod: PaymentMethod;
    waiveFee?: boolean;
    isLostTicketRecovery?: boolean;
    recoveryNotes?: string;
  }): Promise<CheckoutCompletionResult> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      if (state.business && state.business.status !== 'active') {
        throw new Error('Business is currently suspended by Platform Administrator.');
      }
      const session = state.sessions.find((s) => s.id === params.sessionId);
      if (!session) throw new Error('Parking session not found');
      if (session.status !== 'active') {
        throw new Error(
          `Session is already ${session.status} and cannot be checked out again.`
        );
      }

      const exitTime = new Date().toISOString();
      const feeCalc = calculateFeeFromSnapshot(
        session.pricing_snapshot,
        session.entry_time,
        exitTime
      );

      const isFree = feeCalc.calculated_fee <= 0;
      const isWaived = Boolean(params.waiveFee);
      const paymentStatus = isFree || isWaived ? 'waived' : 'paid';
      const effectiveMethod: PaymentMethod = isFree
        ? 'free'
        : isWaived
        ? 'waived'
        : params.paymentMethod;

      const payment: Payment = {
        id: crypto.randomUUID(),
        business_id: session.business_id,
        session_id: session.id,
        amount: paymentStatus === 'waived' ? 0 : feeCalc.calculated_fee,
        currency: feeCalc.currency,
        payment_method: effectiveMethod,
        status: paymentStatus,
        recorded_by: state.profile.id,
        paid_at: exitTime,
        created_at: exitTime,
      };

      session.exit_time = exitTime;
      session.status = 'completed';
      session.completed_by = state.profile.id;
      session.calculated_fee = feeCalc.calculated_fee;
      session.payment_status = paymentStatus;
      session.lost_ticket_recovered = Boolean(params.isLostTicketRecovery);
      session.updated_at = exitTime;

      state.payments.unshift(payment);

      if (params.isLostTicketRecovery) {
        state.auditLogs.unshift({
          id: crypto.randomUUID(),
          business_id: session.business_id,
          user_id: state.profile.id,
          action: 'session.lost_ticket_recovered',
          entity_type: 'parking_session',
          entity_id: session.id,
          details: {
            parking_code: session.parking_code,
            vehicle_type: session.vehicle_type,
            original_entry_time: session.entry_time,
            recovery_notes: params.recoveryNotes || null,
          },
          created_at: exitTime,
        });
      }

      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: session.business_id,
        user_id: state.profile.id,
        action: 'session.completed',
        entity_type: 'parking_session',
        entity_id: session.id,
        details: {
          parking_code: session.parking_code,
          duration_minutes: feeCalc.duration_minutes,
          calculated_fee: feeCalc.calculated_fee,
          currency: feeCalc.currency,
          payment_status: paymentStatus,
          payment_method: effectiveMethod,
          lost_ticket_recovered: Boolean(params.isLostTicketRecovery),
        },
        created_at: exitTime,
      });

      savePreviewState(state);

      return {
        session: { ...session },
        payment,
        fee_calculation: feeCalc,
      };
    }

    const { data, error } = await supabase.rpc('complete_parking_checkout', {
      p_session_id: params.sessionId,
      p_payment_method: params.paymentMethod,
      p_waive_fee: Boolean(params.waiveFee),
      p_is_lost_ticket_recovery: Boolean(params.isLostTicketRecovery),
      p_recovery_notes: params.recoveryNotes ?? null,
    });
    if (error) throw error;
    return data as CheckoutCompletionResult;
  },

  /**
   * Resets failed code lookup attempts in Local Preview Mode for testing convenience
   */
  resetPreviewLookupLockout(): void {
    const state = loadPreviewState();
    state.lookupAttempts = [];
    savePreviewState(state);
  },
};

