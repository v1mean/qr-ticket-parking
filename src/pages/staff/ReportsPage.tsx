import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  DollarSign,
  Clock,
  Bike,
  Car,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  reportsService,
  type ReportPeriod,
  type ParkingReportsData,
} from '@/services/reportsService';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type AuditFilter = 'all' | 'approvals' | 'checkouts' | 'recovery' | 'settings';

export function ReportsPage() {
  const { t } = useTranslation();
  const { business, isPreviewMode } = useAuth();

  const [period, setPeriod] = useState<ReportPeriod>('weekly');
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
  const [report, setReport] = useState<ParkingReportsData | null>(null);

  const loadReports = useCallback(async () => {
    if (!business) return;
    const data = await reportsService.getParkingReports(business.id, period);
    setReport(data);
  }, [business, period]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleSeedSample = () => {
    if (!business) return;
    reportsService.seedPreviewSampleHistory(business.id);
    loadReports();
  };

  const totalVehicles =
    (report?.motorcycleCount || 0) + (report?.carCount || 0);
  const motoPct =
    totalVehicles > 0
      ? Math.round(((report?.motorcycleCount || 0) / totalVehicles) * 100)
      : 0;
  const carPct = totalVehicles > 0 ? 100 - motoPct : 0;

  const filteredAuditLogs = (report?.auditLogs || []).filter((log) => {
    if (auditFilter === 'all') return true;
    if (auditFilter === 'approvals') return log.action.startsWith('request.');
    if (auditFilter === 'checkouts')
      return log.action === 'session.completed';
    if (auditFilter === 'recovery')
      return log.action === 'session.lost_ticket_recovered';
    return (
      log.action.startsWith('business.') ||
      log.action.startsWith('location.') ||
      log.action.startsWith('qr_code.') ||
      log.action.startsWith('staff.') ||
      log.action.startsWith('pricing.')
    );
  });

  return (
    <div className="space-y-xl">
      {/* Page Header & Period Selector */}
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="space-y-1">
          <h1 className="text-heading-2 text-ink">{t('reportsPage.title')}</h1>
          <p className="text-body-sm text-ink-muted">
            {t('reportsPage.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPreviewMode && (
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={handleSeedSample}
            >
              <Plus className="h-3.5 w-3.5 text-primary" />
              {t('historyPage.seedSampleBtn')}
            </Button>
          )}

          {(['daily', 'weekly', 'monthly'] as ReportPeriod[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={cn(
                'px-md py-2 rounded-md text-body-sm font-medium transition-colors',
                period === p
                  ? 'bg-primary text-white'
                  : 'bg-surface text-ink-secondary border border-hairline hover:bg-canvas-soft'
              )}
            >
              {t(`reportsPage.periods.${p}`)}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Core Analytics Cards (Section 6.2 Page 5) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
        <Card variant="elevated" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('reportsPage.metrics.totalSessions')}
            </span>
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <p className="text-heading-1 text-ink">
            {report?.totalSessions ?? 0}
          </p>
          <p className="text-caption text-ink-faint">
            {report?.completedSessions ?? 0} {t('common.status.completed')} •{' '}
            {report?.activeSessions ?? 0} {t('common.status.active')}
          </p>
        </Card>

        <Card variant="elevated" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('reportsPage.metrics.totalRevenue')}
            </span>
            <DollarSign className="h-4 w-4 text-accent-green" />
          </div>
          <p className="text-heading-1 text-ink">
            ${(report?.totalRevenueUsd ?? 0).toFixed(2)}
          </p>
          <p className="text-caption text-ink-faint">
            {report?.recoveredCount ?? 0} {t('historyPage.recoveredTag')}
          </p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('reportsPage.metrics.avgDuration')}
            </span>
            <Clock className="h-4 w-4 text-accent-orange" />
          </div>
          <p className="text-heading-1 text-ink">
            {report?.avgDurationMinutes ?? 0}{' '}
            <span className="text-body-md font-normal text-ink-muted">
              {t('checkoutPage.sessionDetails.minutesUnit')}
            </span>
          </p>
        </Card>

        <Card variant="default" className="space-y-2">
          <div className="flex items-center justify-between text-ink-muted">
            <span className="text-eyebrow uppercase">
              {t('reportsPage.metrics.vehicleSplit')}
            </span>
            <Car className="h-4 w-4 text-accent-teal" />
          </div>
          <p className="text-heading-1 text-ink">
            {report?.motorcycleCount ?? 0} / {report?.carCount ?? 0}
          </p>
          <p className="text-caption text-ink-faint">
            {motoPct}% {t('common.vehicles.motorcycle')} • {carPct}%{' '}
            {t('common.vehicles.car')}
          </p>
        </Card>
      </div>

      {/* Vehicle Type Distribution Progress Card */}
      <Card variant="default" className="space-y-md">
        <h2 className="text-heading-3 text-ink">
          {t('reportsPage.vehicleBreakdownTitle')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-lg">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-body-sm">
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <Bike className="h-4 w-4 text-accent-teal" />
                {t('common.vehicles.motorcycle')}
              </span>
              <span className="text-ink-muted">
                {report?.motorcycleCount ?? 0} ({motoPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-canvas-soft overflow-hidden border border-hairline">
              <div
                className="h-full bg-accent-teal transition-all"
                style={{ width: `${motoPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-body-sm">
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <Car className="h-4 w-4 text-primary" />
                {t('common.vehicles.car')}
              </span>
              <span className="text-ink-muted">
                {report?.carCount ?? 0} ({carPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-canvas-soft overflow-hidden border border-hairline">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${carPct}%` }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Daily Activity & Revenue Breakdown Table */}
      <Card variant="default" className="p-0 overflow-hidden">
        <div className="p-lg border-b border-hairline">
          <h2 className="text-heading-3 text-ink">
            {t('reportsPage.dailyBreakdownTitle')}
          </h2>
        </div>

        {!report || report.dailyBreakdown.length === 0 ? (
          <div className="p-xl text-center text-body-sm text-ink-muted">
            {t('reportsPage.noDataMessage')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                  <th className="py-sm px-md">{t('reportsPage.columns.date')}</th>
                  <th className="py-sm px-md">
                    {t('reportsPage.columns.totalSessions')}
                  </th>
                  <th className="py-sm px-md">
                    {t('reportsPage.columns.motorcycles')}
                  </th>
                  <th className="py-sm px-md">{t('reportsPage.columns.cars')}</th>
                  <th className="py-sm px-md text-right">
                    {t('reportsPage.columns.revenue')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-body-sm">
                {report.dailyBreakdown.map((bucket) => (
                  <tr key={bucket.dateLabel} className="bg-surface">
                    <td className="py-sm px-md font-medium text-ink">
                      {bucket.dateLabel}
                    </td>
                    <td className="py-sm px-md">{bucket.sessionsCount}</td>
                    <td className="py-sm px-md text-ink-secondary">
                      {bucket.motorcycleCount}
                    </td>
                    <td className="py-sm px-md text-ink-secondary">
                      {bucket.carCount}
                    </td>
                    <td className="py-sm px-md text-right font-semibold text-ink">
                      ${bucket.revenueUsd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Security & Operational Audit Logs Viewer (Section 8.10 & Phase 6) */}
      <Card variant="default">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {t('reportsPage.auditLogTitle')}
              </CardTitle>
              <CardDescription>
                {t('reportsPage.auditLogSubtitle')}
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: t('reportsPage.auditFilterAll') },
                  {
                    id: 'approvals',
                    label: t('reportsPage.auditFilterApprovals'),
                  },
                  {
                    id: 'checkouts',
                    label: t('reportsPage.auditFilterCheckouts'),
                  },
                  {
                    id: 'recovery',
                    label: t('reportsPage.auditFilterRecovery'),
                  },
                  {
                    id: 'settings',
                    label: t('reportsPage.auditFilterSettings'),
                  },
                ] as { id: AuditFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAuditFilter(f.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-xs text-caption border transition-colors',
                    auditFilter === f.id
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface text-ink-secondary border-hairline'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-hairline text-body-sm">
            {filteredAuditLogs.map((log) => (
              <li
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      log.action === 'session.lost_ticket_recovered'
                        ? 'pending'
                        : log.action === 'request.rejected'
                        ? 'rejected'
                        : 'default'
                    }
                  >
                    {log.action}
                  </Badge>
                  <span className="font-mono text-caption text-ink-secondary">
                    {JSON.stringify(log.details)}
                  </span>
                </div>
                <span className="text-caption text-ink-faint">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

