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
  QrCode,
  ArrowRight,
  CheckCircle,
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
  const { business, role } = useAuth();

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
    <div className="space-y-xl animate-fade-up">
      {/* DESIGN-notion.md Hero Band — Polarity-Flipped Workspace Header */}
      <Card variant="featured" className="relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-lg">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/15 text-[12px] font-semibold text-white/95">
              <span className="h-2 w-2 rounded-full bg-accent-green animate-pulse" />
              <span>{business?.name || t('app.name')}</span>
            </div>
            <h1 className="text-heading-2 text-white">
              {t('dashboardOverview.title')}
            </h1>
            <p className="text-body-sm text-white/80 max-w-xl">
              {t('dashboardOverview.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/dashboard/requests">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="bg-white text-ink border-white hover:bg-canvas-soft"
              >
                <BellRing className="h-4 w-4 text-accent-orange" />
                {t('nav.requests')}
                {summary.pendingRequestsCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-accent-orange text-white text-[11px] font-bold">
                    {summary.pendingRequestsCount}
                  </span>
                )}
              </Button>
            </Link>
            <Link to="/dashboard/checkout">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="bg-white/12 text-white border-white/20 hover:bg-white/20"
              >
                <CheckCircle className="h-4 w-4 text-accent-sky" />
                {t('nav.checkout')}
              </Button>
            </Link>
            {role === 'owner' && (
              <Link to="/dashboard/settings?tab=qr">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="bg-white/12 text-white border-white/20 hover:bg-white/20"
                >
                  <QrCode className="h-4 w-4 text-accent-purple" />
                  QR
                </Button>
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* Pending Requests Realtime Alert Banner */}
      {summary.pendingRequestsCount > 0 && (
        <div className="p-md rounded-xl bg-[#fff4eb] border border-[#f8d7bd] shadow-soft flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg sticker-orange flex items-center justify-center shrink-0">
              <BellRing className="h-5 w-5 animate-bounce" />
            </div>
            <p className="text-body-sm font-semibold text-accent-orange-deep">
              {t('dashboardOverview.pendingAlert', {
                count: summary.pendingRequestsCount,
              })}
            </p>
          </div>
          <Link to="/dashboard/requests">
            <Button type="button" variant="primary" size="sm">
              {t('dashboardOverview.reviewQueueBtn')} ({summary.pendingRequestsCount})
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* 5 Core KPI Metric Cards — Compact 2-Column Bento Grid on Mobile, 5-Column on Desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-sm sm:gap-md">
        <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-eyebrow uppercase text-ink-muted leading-tight">
              {t('dashboardOverview.metrics.currentlyParked')}
            </span>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-blue flex items-center justify-center shrink-0">
              <Car className="h-4 w-4" />
            </div>
          </div>
          <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
            {summary.currentlyParkedCount}
          </p>
        </Card>

        <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-eyebrow uppercase text-ink-muted leading-tight">
              {t('dashboardOverview.metrics.entriesToday')}
            </span>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-green flex items-center justify-center shrink-0">
              <LogIn className="h-4 w-4" />
            </div>
          </div>
          <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
            {summary.entriesTodayCount}
          </p>
        </Card>

        <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-eyebrow uppercase text-ink-muted leading-tight">
              {t('dashboardOverview.metrics.exitsToday')}
            </span>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-purple flex items-center justify-center shrink-0">
              <LogOut className="h-4 w-4" />
            </div>
          </div>
          <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
            {summary.exitsTodayCount}
          </p>
        </Card>

        <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-eyebrow uppercase text-ink-muted leading-tight">
              {t('dashboardOverview.metrics.pendingRequests')}
            </span>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-orange flex items-center justify-center shrink-0">
              <BellRing className="h-4 w-4" />
            </div>
          </div>
          <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
            {summary.pendingRequestsCount}
          </p>
        </Card>

        <Card variant="interactive" className="col-span-2 lg:col-span-1 p-sm sm:p-md space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-eyebrow uppercase text-ink-muted leading-tight">
              {t('dashboardOverview.metrics.todayRevenue')}
            </span>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-teal flex items-center justify-center shrink-0">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
            ${summary.todayRevenueUsd.toFixed(2)}
          </p>
        </Card>
      </div>

      {/* Recent Parking Activity — Mobile Card List (< md) & Desktop Table (>= md) */}
      <Card variant="elevated" className="p-0 overflow-hidden">
        <div className="p-md sm:p-lg border-b border-hairline flex items-center justify-between bg-surface">
          <h2 className="text-title sm:text-heading-3 text-ink">
            {t('dashboardOverview.recentActivityTitle')}
          </h2>
          <Link
            to="/dashboard/history"
            className="text-caption font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
          >
            {t('nav.history')}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {summary.recentSessions.length === 0 ? (
          <div className="p-xxl text-center space-y-sm bg-canvas-soft/40">
            <div className="mx-auto h-11 w-11 rounded-xl sticker-blue flex items-center justify-center">
              <Car className="h-5 w-5" />
            </div>
            <p className="text-body-sm text-ink-muted">
              {t('dashboardOverview.noRecentActivity')}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List (Zero Horizontal Scroll) */}
            <div className="md:hidden divide-y divide-hairline">
              {summary.recentSessions.map((session) => (
                <div key={session.id} className="p-md space-y-2.5 bg-surface">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-8 w-8 rounded-md inline-flex items-center justify-center shrink-0 ${
                          session.vehicle_type === 'motorcycle'
                            ? 'sticker-teal'
                            : 'sticker-blue'
                        }`}
                      >
                        {session.vehicle_type === 'motorcycle' ? (
                          <Bike className="h-4 w-4" />
                        ) : (
                          <Car className="h-4 w-4" />
                        )}
                      </span>
                      <span className="inline-flex px-2.5 py-0.5 rounded-md bg-canvas-soft border border-hairline font-mono font-bold text-ink tracking-widest text-body-sm">
                        {session.parking_code}
                      </span>
                    </div>
                    <Badge
                      variant={
                        session.status === 'active' ? 'active' : 'completed'
                      }
                    >
                      {t(`common.status.${session.status}`)}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-caption text-ink-muted">
                    <span className="truncate">{session.location_name}</span>
                    <span className="shrink-0">
                      {new Date(session.entry_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <Link
                    to={`/receipt/${session.receipt_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block"
                  >
                    <Button
                      type="button"
                      variant="utility"
                      size="sm"
                      className="w-full min-h-[40px]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t('dashboardOverview.viewReceiptLink')}
                    </Button>
                  </Link>
                </div>
              ))}
            </div>

            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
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
                    <tr
                      key={session.id}
                      className="bg-surface hover:bg-canvas-soft/60 transition-colors"
                    >
                      <td className="py-sm px-md">
                        <span className="inline-flex px-2.5 py-0.5 rounded-md bg-canvas-soft border border-hairline font-mono font-bold text-ink tracking-widest">
                          {session.parking_code}
                        </span>
                      </td>
                      <td className="py-sm px-md">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`h-7 w-7 rounded-md inline-flex items-center justify-center ${
                              session.vehicle_type === 'motorcycle'
                                ? 'sticker-teal'
                                : 'sticker-blue'
                            }`}
                          >
                            {session.vehicle_type === 'motorcycle' ? (
                              <Bike className="h-3.5 w-3.5" />
                            ) : (
                              <Car className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="font-medium text-ink">
                            {t(`common.vehicles.${session.vehicle_type}`)}
                          </span>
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
          </>
        )}
      </Card>
    </div>
  );
}
