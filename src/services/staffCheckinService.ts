import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import type {
  ParkingRequest,
  ParkingSession,
  PricingSnapshot,
  VehicleType,
} from '@/types';

export interface StaffDashboardSummary {
  currentlyParkedCount: number;
  entriesTodayCount: number;
  exitsTodayCount: number;
  pendingRequestsCount: number;
  todayRevenueUsd: number;
  recentSessions: (ParkingSession & { location_name?: string })[];
}

function generateCollisionSafeSixDigitCode(existingActiveCodes: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const num = (buf[0] % 900000) + 100000;
    const code = String(num).padStart(6, '0');
    if (!existingActiveCodes.has(code)) {
      return code;
    }
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function isSameUtcDay(isoString: string | null): boolean {
  if (!isoString) return false;
  const d = new Date(isoString);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export const staffCheckinService = {
  async getDashboardSummary(businessId: string): Promise<StaffDashboardSummary> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const locMap = new Map(state.locations.map((l) => [l.id, l.name]));
      const bizSessions = state.sessions.filter((s) => s.business_id === businessId);
      const bizRequests = state.requests.filter((r) => r.business_id === businessId);

      const currentlyParkedCount = bizSessions.filter(
        (s) => s.status === 'active'
      ).length;
      const entriesTodayCount = bizSessions.filter((s) =>
        isSameUtcDay(s.entry_time)
      ).length;
      const exitsTodayCount = bizSessions.filter(
        (s) => s.status === 'completed' && isSameUtcDay(s.exit_time)
      ).length;
      const pendingRequestsCount = bizRequests.filter(
        (r) => r.status === 'pending'
      ).length;

      const todayRevenueUsd = bizSessions
        .filter(
          (s) =>
            s.status === 'completed' &&
            s.payment_status === 'paid' &&
            isSameUtcDay(s.exit_time)
        )
        .reduce((sum, s) => sum + (s.calculated_fee || 0), 0);

      const recentSessions = bizSessions.slice(0, 8).map((s) => ({
        ...s,
        location_name: locMap.get(s.location_id) || 'Main Entrance',
      }));

      return {
        currentlyParkedCount,
        entriesTodayCount,
        exitsTodayCount,
        pendingRequestsCount,
        todayRevenueUsd,
        recentSessions,
      };
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startIso = startOfToday.toISOString();

    const [
      activeRes,
      entriesRes,
      exitsRes,
      pendingRes,
      paymentsRes,
      recentRes,
      locsRes,
    ] = await Promise.all([
      supabase
        .from('parking_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'active'),
      supabase
        .from('parking_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .gte('entry_time', startIso),
      supabase
        .from('parking_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'completed')
        .gte('exit_time', startIso),
      supabase
        .from('parking_requests')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'pending'),
      supabase
        .from('payments')
        .select('amount')
        .eq('business_id', businessId)
        .eq('status', 'paid')
        .gte('paid_at', startIso),
      supabase
        .from('parking_sessions')
        .select('*')
        .eq('business_id', businessId)
        .order('entry_time', { ascending: false })
        .limit(8),
      supabase
        .from('parking_locations')
        .select('id, name')
        .eq('business_id', businessId),
    ]);

    const locMap = new Map(
      ((locsRes.data || []) as { id: string; name: string }[]).map((l) => [
        l.id,
        l.name,
      ])
    );

    const todayRevenueUsd = ((paymentsRes.data || []) as { amount: number }[]).reduce(
      (acc, p) => acc + Number(p.amount || 0),
      0
    );

    return {
      currentlyParkedCount: activeRes.count || 0,
      entriesTodayCount: entriesRes.count || 0,
      exitsTodayCount: exitsRes.count || 0,
      pendingRequestsCount: pendingRes.count || 0,
      todayRevenueUsd,
      recentSessions: ((recentRes.data || []) as ParkingSession[]).map((s) => ({
        ...s,
        location_name: locMap.get(s.location_id) || 'Entrance',
      })),
    };
  },

  async getPendingRequests(
    businessId: string
  ): Promise<(ParkingRequest & { location_name?: string })[]> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const locMap = new Map(state.locations.map((l) => [l.id, l.name]));
      return state.requests
        .filter((r) => r.business_id === businessId && r.status === 'pending')
        .map((r) => ({
          ...r,
          location_name: locMap.get(r.location_id) || 'Main Entrance',
        }));
    }

    const [reqRes, locRes] = await Promise.all([
      supabase
        .from('parking_requests')
        .select('*')
        .eq('business_id', businessId)
        .eq('status', 'pending')
        .order('requested_at', { ascending: true }),
      supabase
        .from('parking_locations')
        .select('id, name')
        .eq('business_id', businessId),
    ]);
    if (reqRes.error) throw reqRes.error;

    const locMap = new Map(
      ((locRes.data || []) as { id: string; name: string }[]).map((l) => [
        l.id,
        l.name,
      ])
    );

    return ((reqRes.data || []) as ParkingRequest[]).map((r) => ({
      ...r,
      location_name: locMap.get(r.location_id) || 'Entrance',
    }));
  },

  async approveParkingRequest(requestId: string): Promise<ParkingSession> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      if (state.business && state.business.status !== 'active') {
        throw new Error('Business is currently suspended by Platform Administrator.');
      }
      const req = state.requests.find((r) => r.id === requestId);
      if (!req) throw new Error('Parking request not found');
      if (req.status !== 'pending') {
        throw new Error(`Request is already ${req.status}`);
      }

      const loc = state.locations.find((l) => l.id === req.location_id);
      const rate = state.rates.find(
        (r) =>
          r.location_id === req.location_id &&
          r.vehicle_type === req.vehicle_type &&
          r.is_active
      );

      const isFree =
        loc?.parking_type === 'free' || !rate || rate.pricing_type === 'free';

      const pricingSnapshot: PricingSnapshot = {
        pricing_type: isFree ? 'free' : rate.pricing_type,
        base_price: isFree ? 0 : rate.base_price,
        additional_hour_price: isFree ? null : rate.additional_hour_price,
        maximum_daily_price: isFree ? null : rate.maximum_daily_price,
        rounding_method: isFree ? 'ceil_hour' : rate.rounding_method,
        currency: rate?.currency || 'USD',
      };

      const activeCodes = new Set(
        state.sessions
          .filter(
            (s) => s.business_id === req.business_id && s.status === 'active'
          )
          .map((s) => s.parking_code)
      );

      const parkingCode = generateCollisionSafeSixDigitCode(activeCodes);
      const now = new Date().toISOString();

      req.status = 'approved';
      req.reviewed_by = state.profile.id;
      req.reviewed_at = now;

      const session: ParkingSession = {
        id: crypto.randomUUID(),
        business_id: req.business_id,
        location_id: req.location_id,
        request_id: req.id,
        receipt_token: req.receipt_token,
        parking_code: parkingCode,
        vehicle_type: req.vehicle_type,
        entry_time: now,
        exit_time: null,
        status: 'active',
        approved_by: state.profile.id,
        completed_by: null,
        pricing_snapshot: pricingSnapshot,
        calculated_fee: isFree ? 0 : null,
        payment_status: isFree ? 'waived' : 'pending',
        lost_ticket_recovered: false,
        created_at: now,
        updated_at: now,
      };

      state.sessions.unshift(session);
      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: req.business_id,
        user_id: state.profile.id,
        action: 'request.approved',
        entity_type: 'parking_session',
        entity_id: session.id,
        details: {
          request_id: req.id,
          parking_code: parkingCode,
          vehicle_type: req.vehicle_type,
        },
        created_at: now,
      });

      savePreviewState(state);
      return session;
    }

    const { data, error } = await supabase.rpc('approve_parking_request', {
      p_request_id: requestId,
    });
    if (error) throw error;
    return data as ParkingSession;
  },

  async rejectParkingRequest(
    requestId: string,
    rejectionReason?: string
  ): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      if (state.business && state.business.status !== 'active') {
        throw new Error('Business is currently suspended by Platform Administrator.');
      }
      const req = state.requests.find((r) => r.id === requestId);
      if (!req) throw new Error('Parking request not found');
      if (req.status !== 'pending') {
        throw new Error(`Request is already ${req.status}`);
      }

      const now = new Date().toISOString();
      req.status = 'rejected';
      req.reviewed_by = state.profile.id;
      req.reviewed_at = now;
      req.rejection_reason = rejectionReason || null;

      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: req.business_id,
        user_id: state.profile.id,
        action: 'request.rejected',
        entity_type: 'parking_request',
        entity_id: req.id,
        details: {
          vehicle_type: req.vehicle_type,
          reason: rejectionReason || null,
        },
        created_at: now,
      });

      savePreviewState(state);
      return;
    }

    const { error } = await supabase.rpc('reject_parking_request', {
      p_request_id: requestId,
      p_rejection_reason: rejectionReason ?? null,
    });
    if (error) throw error;
  },

  /**
   * Helper for Local Preview Mode: creates a simulated incoming customer request
   * so staff can test real-time queue notifications and approval with one click.
   */
  async simulateIncomingRequest(
    businessId: string,
    vehicleType: VehicleType
  ): Promise<ParkingRequest> {
    const state = loadPreviewState();
    const loc = state.locations.find((l) => l.business_id === businessId) || state.locations[0];
    const qr =
      state.qrCodes.find((q) => q.location_id === loc?.id && q.status === 'active') ||
      state.qrCodes[0];

    if (!loc || !qr) {
      throw new Error('Please configure a location and QR code first.');
    }

    const now = new Date().toISOString();
    const distance = Math.round((8 + Math.random() * 25) * 10) / 10;
    const accuracy = Math.round(10 + Math.random() * 15);

    const newReq: ParkingRequest = {
      id: crypto.randomUUID(),
      business_id: businessId,
      location_id: loc.id,
      qr_code_id: qr.id,
      receipt_token: crypto.randomUUID(),
      vehicle_type: vehicleType,
      customer_latitude: loc.latitude + 0.0001,
      customer_longitude: loc.longitude + 0.0001,
      location_accuracy_meters: accuracy,
      calculated_distance_meters: distance,
      gps_verified: true,
      status: 'pending',
      requested_at: now,
      reviewed_by: null,
      reviewed_at: null,
      rejection_reason: null,
    };

    state.requests.unshift(newReq);
    savePreviewState(state);
    return newReq;
  },
};

