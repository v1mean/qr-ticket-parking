import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import type {
  ParkingSession,
  AuditLog,
  VehicleType,
  SessionStatus,
  Payment,
} from '@/types';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';

export interface HistorySessionItem {
  session: ParkingSession;
  location_name: string;
}

export interface DailyBreakdownBucket {
  dateLabel: string;
  sessionsCount: number;
  motorcycleCount: number;
  carCount: number;
  revenueUsd: number;
}

export interface ParkingReportsData {
  period: ReportPeriod;
  totalSessions: number;
  completedSessions: number;
  activeSessions: number;
  motorcycleCount: number;
  carCount: number;
  recoveredCount: number;
  totalRevenueUsd: number;
  avgDurationMinutes: number;
  dailyBreakdown: DailyBreakdownBucket[];
  auditLogs: AuditLog[];
}

export const reportsService = {
  async searchParkingHistory(params: {
    businessId: string;
    parkingCode?: string;
    entryDate?: string;
    vehicleType?: VehicleType | '';
    status?: SessionStatus | '';
    recoveredOnly?: boolean;
  }): Promise<HistorySessionItem[]> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const locMap = new Map(state.locations.map((l) => [l.id, l.name]));
      const cleanCode = (params.parkingCode || '').trim();

      return state.sessions
        .filter((s) => {
          if (s.business_id !== params.businessId) return false;
          if (cleanCode && !s.parking_code.includes(cleanCode)) return false;
          if (params.vehicleType && s.vehicle_type !== params.vehicleType) {
            return false;
          }
          if (params.status && s.status !== params.status) return false;
          if (params.recoveredOnly && !s.lost_ticket_recovered) return false;
          if (params.entryDate) {
            const sessionDate = new Date(s.entry_time)
              .toISOString()
              .slice(0, 10);
            if (sessionDate !== params.entryDate) return false;
          }
          return true;
        })
        .map((session) => ({
          session,
          location_name: locMap.get(session.location_id) || 'Main Entrance',
        }));
    }

    const { data, error } = await supabase.rpc('search_parking_history', {
      p_business_id: params.businessId,
      p_parking_code: params.parkingCode || null,
      p_entry_date: params.entryDate || null,
      p_vehicle_type: params.vehicleType || null,
      p_status: params.status || null,
      p_recovered_only: Boolean(params.recoveredOnly),
    });
    if (error) throw error;
    return (data || []) as HistorySessionItem[];
  },

  async getParkingReports(
    businessId: string,
    period: ReportPeriod
  ): Promise<ParkingReportsData> {
    const now = Date.now();
    const cutoffMs =
      period === 'daily'
        ? new Date().setHours(0, 0, 0, 0)
        : period === 'weekly'
        ? now - 7 * 24 * 60 * 60 * 1000
        : now - 30 * 24 * 60 * 60 * 1000;

    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const sessions = state.sessions.filter(
        (s) =>
          s.business_id === businessId &&
          new Date(s.entry_time).getTime() >= cutoffMs
      );

      const totalSessions = sessions.length;
      const completedSessions = sessions.filter(
        (s) => s.status === 'completed'
      ).length;
      const activeSessions = sessions.filter(
        (s) => s.status === 'active'
      ).length;
      const motorcycleCount = sessions.filter(
        (s) => s.vehicle_type === 'motorcycle'
      ).length;
      const carCount = sessions.filter((s) => s.vehicle_type === 'car').length;
      const recoveredCount = sessions.filter(
        (s) => s.lost_ticket_recovered
      ).length;

      const totalRevenueUsd = sessions
        .filter((s) => s.status === 'completed' && s.payment_status === 'paid')
        .reduce((acc, s) => acc + Number(s.calculated_fee || 0), 0);

      const totalDurationMins = sessions.reduce((acc, s) => {
        const endMs = s.exit_time ? new Date(s.exit_time).getTime() : now;
        const startMs = new Date(s.entry_time).getTime();
        return acc + Math.max((endMs - startMs) / 60000, 1);
      }, 0);

      const avgDurationMinutes =
        totalSessions > 0
          ? Math.round((totalDurationMins / totalSessions) * 10) / 10
          : 0;

      // Group by date for breakdown table
      const bucketMap = new Map<string, DailyBreakdownBucket>();
      sessions.forEach((s) => {
        const dateKey = new Date(s.entry_time).toISOString().slice(0, 10);
        const existing = bucketMap.get(dateKey) || {
          dateLabel: dateKey,
          sessionsCount: 0,
          motorcycleCount: 0,
          carCount: 0,
          revenueUsd: 0,
        };
        existing.sessionsCount += 1;
        if (s.vehicle_type === 'motorcycle') existing.motorcycleCount += 1;
        if (s.vehicle_type === 'car') existing.carCount += 1;
        if (s.status === 'completed' && s.payment_status === 'paid') {
          existing.revenueUsd =
            Math.round(
              (existing.revenueUsd + Number(s.calculated_fee || 0)) * 100
            ) / 100;
        }
        bucketMap.set(dateKey, existing);
      });

      const dailyBreakdown = Array.from(bucketMap.values()).sort((a, b) =>
        b.dateLabel.localeCompare(a.dateLabel)
      );

      const auditLogs = state.auditLogs
        .filter((l) => l.business_id === businessId)
        .slice(0, 30);

      return {
        period,
        totalSessions,
        completedSessions,
        activeSessions,
        motorcycleCount,
        carCount,
        recoveredCount,
        totalRevenueUsd: Math.round(totalRevenueUsd * 100) / 100,
        avgDurationMinutes,
        dailyBreakdown,
        auditLogs,
      };
    }

    const [rpcRes, sessionsRes, logsRes] = await Promise.all([
      supabase.rpc('get_parking_reports', {
        p_business_id: businessId,
        p_period: period,
      }),
      supabase
        .from('parking_sessions')
        .select('*')
        .eq('business_id', businessId)
        .gte('entry_time', new Date(cutoffMs).toISOString())
        .order('entry_time', { ascending: false }),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (rpcRes.error) throw rpcRes.error;
    const summary = rpcRes.data as Record<string, number>;
    const rawSessions = (sessionsRes.data || []) as ParkingSession[];

    const bucketMap = new Map<string, DailyBreakdownBucket>();
    rawSessions.forEach((s) => {
      const dateKey = new Date(s.entry_time).toISOString().slice(0, 10);
      const existing = bucketMap.get(dateKey) || {
        dateLabel: dateKey,
        sessionsCount: 0,
        motorcycleCount: 0,
        carCount: 0,
        revenueUsd: 0,
      };
      existing.sessionsCount += 1;
      if (s.vehicle_type === 'motorcycle') existing.motorcycleCount += 1;
      if (s.vehicle_type === 'car') existing.carCount += 1;
      if (s.status === 'completed' && s.payment_status === 'paid') {
        existing.revenueUsd =
          Math.round(
            (existing.revenueUsd + Number(s.calculated_fee || 0)) * 100
          ) / 100;
      }
      bucketMap.set(dateKey, existing);
    });

    return {
      period,
      totalSessions: Number(summary.total_sessions || 0),
      completedSessions: Number(summary.completed_sessions || 0),
      activeSessions: Number(summary.active_sessions || 0),
      motorcycleCount: Number(summary.motorcycle_count || 0),
      carCount: Number(summary.car_count || 0),
      recoveredCount: Number(summary.recovered_count || 0),
      totalRevenueUsd: Number(summary.total_revenue || 0),
      avgDurationMinutes: Number(summary.avg_duration_minutes || 0),
      dailyBreakdown: Array.from(bucketMap.values()),
      auditLogs: (logsRes.data || []) as AuditLog[],
    };
  },

  /**
   * Seeds sample historical sessions in Local Preview Mode so Owners can test
   * Daily, Weekly, and Monthly analytics and history filters with 1 click.
   */
  seedPreviewSampleHistory(businessId: string): void {
    const state = loadPreviewState();
    const loc =
      state.locations.find((l) => l.business_id === businessId) ||
      state.locations[0];
    if (!loc) return;

    const sampleItems: {
      daysAgo: number;
      durationMins: number;
      vehicle: VehicleType;
      fee: number;
      recovered: boolean;
    }[] = [
      { daysAgo: 0, durationMins: 45, vehicle: 'motorcycle', fee: 0.25, recovered: false },
      { daysAgo: 0, durationMins: 120, vehicle: 'car', fee: 1.0, recovered: false },
      { daysAgo: 1, durationMins: 75, vehicle: 'motorcycle', fee: 0.25, recovered: true },
      { daysAgo: 1, durationMins: 185, vehicle: 'car', fee: 2.0, recovered: false },
      { daysAgo: 2, durationMins: 50, vehicle: 'motorcycle', fee: 0.25, recovered: false },
      { daysAgo: 3, durationMins: 95, vehicle: 'car', fee: 1.0, recovered: false },
      { daysAgo: 5, durationMins: 60, vehicle: 'motorcycle', fee: 0.25, recovered: false },
      { daysAgo: 12, durationMins: 240, vehicle: 'car', fee: 2.0, recovered: false },
    ];

    sampleItems.forEach((item) => {
      const exitMs = Date.now() - item.daysAgo * 24 * 60 * 60 * 1000 - 3600000;
      const entryMs = exitMs - item.durationMins * 60000;
      const entryIso = new Date(entryMs).toISOString();
      const exitIso = new Date(exitMs).toISOString();
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const sessionId = crypto.randomUUID();

      const session: ParkingSession = {
        id: sessionId,
        business_id: businessId,
        location_id: loc.id,
        request_id: crypto.randomUUID(),
        receipt_token: crypto.randomUUID(),
        parking_code: code,
        vehicle_type: item.vehicle,
        entry_time: entryIso,
        exit_time: exitIso,
        status: 'completed',
        approved_by: state.profile.id,
        completed_by: state.profile.id,
        pricing_snapshot: {
          pricing_type: item.vehicle === 'motorcycle' ? 'fixed' : 'hourly',
          base_price: item.vehicle === 'motorcycle' ? 0.25 : 0.5,
          additional_hour_price: item.vehicle === 'motorcycle' ? null : 0.5,
          maximum_daily_price: item.vehicle === 'motorcycle' ? 1.0 : 5.0,
          rounding_method: 'ceil_hour',
          currency: 'USD',
        },
        calculated_fee: item.fee,
        payment_status: 'paid',
        lost_ticket_recovered: item.recovered,
        created_at: entryIso,
        updated_at: exitIso,
      };

      const payment: Payment = {
        id: crypto.randomUUID(),
        business_id: businessId,
        session_id: sessionId,
        amount: item.fee,
        currency: 'USD',
        payment_method: 'cash',
        status: 'paid',
        recorded_by: state.profile.id,
        paid_at: exitIso,
        created_at: exitIso,
      };

      state.sessions.push(session);
      state.payments.push(payment);
    });

    savePreviewState(state);
  },
};

