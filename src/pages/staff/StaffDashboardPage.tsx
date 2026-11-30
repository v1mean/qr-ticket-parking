import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Car,
  Bike,
  LogIn,
  LogOut,
  BellRing,
  DollarSign,
  ExternalLink,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  staffCheckinService,
  type StaffDashboardSummary,
} from '@/services/staffCheckinService';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function StaffDashboardPage() {
  const { t } = useTranslation();
  const { business } = useAuth();

  const [summary, setSummary] = useState<StaffDashboardSummary>({
    currentlyParkedCount: 0,
    entriesTodayCount: 0,
    exitsTodayCount: 0,
    pendingRequestsCount: 0,
    todayRevenueUsd: 0,
    recentSessions: [],
  });

  const loadDashboard = useCallback(async () => {
    if (!business) return;
    const res = await staffCheckinService.getDashboardSummary(business.id);
    setSummary(res);
  }, [business]);

  useEffect(() => {
    loadDashboard();

    if (!isSupabaseConfigured) {
      const onStorage = () => loadDashboard();
      window.addEventListener('storage', onStorage);
      const timer = setInterval(loadDashboard, 3000);
      return () => {
        window.removeEventListener('storage', onStorage);
        clearInterval(timer);
      };
    }

    if (!business) return;
    const channel = supabase
      .channel(`dashboard-overview-${business.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'parking_requests',
          filter: `business_id=eq.${business.id}`,
        },
        () => loadDashboard()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'parking_sessions',
          filter: `business_id=eq.${business.id}`,
        },
        () => loadDashboard()
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          loadDashboard();
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [business, loadDashboard]);

  return (
    <div className="space-y-xl">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-heading-2 text-ink">{t('dashboardOverview.title')}</h1>
        <p className="text-body-sm text-ink-muted">
          {t('dashboardOverview.subtitle')}
        </p>
      </div>

      {/* Pending Requests Realtime Alert Banner */}
      {summary.pendingRequestsCount > 0 && (
        <div className="p-md rounded-lg bg-[#fff4eb] border border-[#f8d7bd] flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-surface border border-[#f8d7bd] flex items-center justify-center text-accent-orange shrink-0">
              <BellRing className="h-4 w-4 animate-bounce" />
            </div>
            <p className="text-body-sm font-medium text-accent-orange-deep">
              {t('dashboardOverview.pendingAlert', {
                count: summary.pendingRequestsCount,
              })}
            </p>
          </div>
          <Link to="/dashboard/requests">
            <Button type="button" variant="primary" size="sm">
              {t('dashboardOverview.reviewQueueBtn')} ({summary.pendingRequestsCount})
            </Button>
          </Link>
        </div>
      )}

      {/* 5 Core KPI Metric Cards (Section 6.2 Page 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-md">
        <Card variant="elevated" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('dashboardOverview.metrics.currentlyParked')}
            </span>
            <Car className="h-4 w-4 text-primary" />
          </div>
          <p className="text-heading-1 text-ink">{summary.currentlyParkedCount}</p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('dashboardOverview.metrics.entriesToday')}
            </span>
            <LogIn className="h-4 w-4 text-accent-green" />
          </div>
          <p className="text-heading-1 text-ink">{summary.entriesTodayCount}</p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('dashboardOverview.metrics.exitsToday')}
            </span>
            <LogOut className="h-4 w-4 text-ink-secondary" />
          </div>
          <p className="text-heading-1 text-ink">{summary.exitsTodayCount}</p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('dashboardOverview.metrics.pendingRequests')}
            </span>
            <BellRing className="h-4 w-4 text-accent-orange" />
          </div>
          <p className="text-heading-1 text-ink">{summary.pendingRequestsCount}</p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('dashboardOverview.metrics.todayRevenue')}
            </span>
            <DollarSign className="h-4 w-4 text-accent-teal" />
          </div>
          <p className="text-heading-1 text-ink">
            ${summary.todayRevenueUsd.toFixed(2)}
          </p>
        </Card>
      </div>

      {/* Recent Parking Activity Table — DESIGN-notion.md ex-data-table-cell */}
      <Card variant="default" className="p-0 overflow-hidden">
        <div className="p-lg border-b border-hairline flex items-center justify-between">
          <h2 className="text-heading-3 text-ink">
            {t('dashboardOverview.recentActivityTitle')}
          </h2>
        </div>

        {summary.recentSessions.length === 0 ? (
          <div className="p-xxl text-center text-body-sm text-ink-muted">
            {t('dashboardOverview.noRecentActivity')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                  <th className="py-sm px-md">
                    {t('dashboardOverview.columns.code')}
                  </th>
                  <th className="py-sm px-md">
                    {t('dashboardOverview.columns.vehicle')}
                  </th>
                  <th className="py-sm px-md">
                    {t('dashboardOverview.columns.location')}
                  </th>
                  <th className="py-sm px-md">
                    {t('dashboardOverview.columns.entryTime')}
                  </th>
                  <th className="py-sm px-md">
                    {t('dashboardOverview.columns.status')}
                  </th>
                  <th className="py-sm px-md text-right">
                    {t('dashboardOverview.columns.receipt')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-body-sm">
                {summary.recentSessions.map((session) => (
                  <tr key={session.id} className="bg-surface">
                    <td className="py-sm px-md font-mono font-semibold text-ink tracking-wider">
                      {session.parking_code}
                    </td>
                    <td className="py-sm px-md">
                      <span className="inline-flex items-center gap-1.5">
                        {session.vehicle_type === 'motorcycle' ? (
                          <Bike className="h-4 w-4 text-accent-teal" />
                        ) : (
                          <Car className="h-4 w-4 text-primary" />
                        )}
                        {t(`common.vehicles.${session.vehicle_type}`)}
                      </span>
                    </td>
                    <td className="py-sm px-md text-ink-secondary">
                      {session.location_name}
                    </td>
                    <td className="py-sm px-md text-ink-muted text-caption">
                      {new Date(session.entry_time).toLocaleString()}
                    </td>
                    <td className="py-sm px-md">
                      <Badge
                        variant={
                          session.status === 'active' ? 'active' : 'completed'
                        }
                      >
                        {t(`common.status.${session.status}`)}
                      </Badge>
                    </td>
                    <td className="py-sm px-md text-right">
                      <Link
                        to={`/receipt/${session.receipt_token}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button type="button" variant="utility" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                          {t('dashboardOverview.viewReceiptLink')}
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

