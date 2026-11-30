import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Search,
  RotateCcw,
  LifeBuoy,
  Bike,
  Car,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  reportsService,
  type HistorySessionItem,
} from '@/services/reportsService';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import type { VehicleType, SessionStatus } from '@/types';

export function ParkingHistoryPage() {
  const { t } = useTranslation();
  const { business, isPreviewMode } = useAuth();

  const [codeFilter, setCodeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleType | ''>('');
  const [statusFilter, setStatusFilter] = useState<SessionStatus | ''>('');
  const [recoveredOnly, setRecoveredOnly] = useState(false);

  const [items, setItems] = useState<HistorySessionItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    try {
      const results = await reportsService.searchParkingHistory({
        businessId: business.id,
        parkingCode: codeFilter,
        entryDate: dateFilter || undefined,
        vehicleType: vehicleFilter,
        status: statusFilter,
        recoveredOnly,
      });
      setItems(results);
    } finally {
      setLoading(false);
    }
  }, [
    business,
    codeFilter,
    dateFilter,
    vehicleFilter,
    statusFilter,
    recoveredOnly,
  ]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleReset = () => {
    setCodeFilter('');
    setDateFilter('');
    setVehicleFilter('');
    setStatusFilter('');
    setRecoveredOnly(false);
  };

  const handleSeedSample = () => {
    if (!business) return;
    reportsService.seedPreviewSampleHistory(business.id);
    loadHistory();
  };

  return (
    <div className="space-y-xl">
      {/* Header + Shortcuts */}
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="space-y-1">
          <h1 className="text-heading-2 text-ink">{t('historyPage.title')}</h1>
          <p className="text-body-sm text-ink-muted">
            {t('historyPage.subtitle')}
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
          <Link to="/dashboard/checkout">
            <Button type="button" variant="secondary" size="sm">
              <LifeBuoy className="h-4 w-4 text-primary" />
              {t('historyPage.lostTicketShortcutBtn')}
            </Button>
          </Link>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <Card variant="elevated">
        <CardContent className="space-y-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
            <div>
              <Label>{t('historyPage.searchCodeLabel')}</Label>
              <Input
                value={codeFilter}
                onChange={(e) => setCodeFilter(e.target.value)}
                placeholder={t('historyPage.searchCodePlaceholder')}
                className="font-mono"
              />
            </div>

            <div>
              <Label>{t('historyPage.dateFilterLabel')}</Label>
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
            </div>

            <div>
              <Label>{t('historyPage.vehicleFilterLabel')}</Label>
              <Select
                value={vehicleFilter}
                onChange={(e) =>
                  setVehicleFilter(e.target.value as VehicleType | '')
                }
              >
                <option value="">{t('common.all')}</option>
                <option value="motorcycle">
                  {t('common.vehicles.motorcycle')}
                </option>
                <option value="car">{t('common.vehicles.car')}</option>
              </Select>
            </div>

            <div>
              <Label>{t('historyPage.statusFilterLabel')}</Label>
              <Select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as SessionStatus | '')
                }
              >
                <option value="">{t('common.all')}</option>
                <option value="active">{t('common.status.active')}</option>
                <option value="completed">{t('common.status.completed')}</option>
                <option value="cancelled">{t('common.status.cancelled')}</option>
                <option value="disputed">{t('common.status.disputed')}</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-md pt-xs">
            <label className="inline-flex items-center gap-2 text-body-sm text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={recoveredOnly}
                onChange={(e) => setRecoveredOnly(e.target.checked)}
                className="h-4 w-4 rounded-xs border-[#dddddd] text-primary focus:ring-primary"
              />
              <span>{t('historyPage.recoveredOnlyCheckbox')}</span>
            </label>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="utility"
                size="sm"
                onClick={handleReset}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('historyPage.resetFiltersBtn')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={loadHistory}
                disabled={loading}
              >
                <Search className="h-3.5 w-3.5" />
                {t('historyPage.searchBtn')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Historical Sessions Table — DESIGN-notion.md ex-data-table-cell */}
      <Card variant="default" className="p-0 overflow-hidden">
        <div className="p-lg border-b border-hairline flex items-center justify-between">
          <h2 className="text-heading-3 text-ink">
            {t('historyPage.resultsCountTitle', { count: items.length })}
          </h2>
        </div>

        {items.length === 0 ? (
          <div className="p-xxl text-center text-body-sm text-ink-muted">
            {t('historyPage.emptyMessage')}
          </div>
        ) : (
          <>
            {/* Mobile History Cards (< md) */}
            <div className="md:hidden divide-y divide-hairline">
              {items.map(({ session, location_name }) => (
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
                      <div>
                        <span className="font-mono font-bold text-ink tracking-widest px-2 py-0.5 rounded-md bg-canvas-soft border border-hairline">
                          {session.parking_code}
                        </span>
                        {session.lost_ticket_recovered && (
                          <div className="mt-1">
                            <Badge variant="pending">
                              {t('historyPage.recoveredTag')}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </div>
                    <Badge
                      variant={
                        session.status === 'active' ? 'active' : 'completed'
                      }
                    >
                      {t(`common.status.${session.status}`)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-caption text-ink-muted bg-canvas-soft/70 p-2.5 rounded-md border border-hairline">
                    <div className="truncate">
                      <span className="text-ink-faint block text-[11px]">
                        {t('historyPage.columns.location')}
                      </span>
                      <span className="text-ink-secondary font-medium">
                        {location_name}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-ink-faint block text-[11px]">
                        {t('historyPage.columns.fee')}
                      </span>
                      <span className="text-ink font-semibold">
                        {session.calculated_fee === null
                          ? t('common.status.pending')
                          : session.calculated_fee <= 0
                          ? t('common.status.free')
                          : `$${Number(session.calculated_fee).toFixed(2)}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-faint block text-[11px]">
                        {t('historyPage.columns.entryTime')}
                      </span>
                      <span>
                        {new Date(session.entry_time).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-ink-faint block text-[11px]">
                        {t('historyPage.columns.exitTime')}
                      </span>
                      <span>
                        {session.exit_time
                          ? new Date(session.exit_time).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {session.status === 'active' && (
                      <Link to="/dashboard/checkout" className="block">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="w-full min-h-[40px]"
                        >
                          {t('historyPage.checkoutNowBtn')}
                        </Button>
                      </Link>
                    )}
                    <Link
                      to={`/receipt/${session.receipt_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className={session.status === 'active' ? 'block' : 'col-span-2 block'}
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
                </div>
              ))}
            </div>

            {/* Desktop History Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                    <th className="py-sm px-md">{t('historyPage.columns.code')}</th>
                    <th className="py-sm px-md">
                      {t('historyPage.columns.vehicle')}
                    </th>
                    <th className="py-sm px-md">
                      {t('historyPage.columns.location')}
                    </th>
                    <th className="py-sm px-md">
                      {t('historyPage.columns.entryTime')}
                    </th>
                    <th className="py-sm px-md">
                      {t('historyPage.columns.exitTime')}
                    </th>
                    <th className="py-sm px-md">{t('historyPage.columns.fee')}</th>
                    <th className="py-sm px-md">
                      {t('historyPage.columns.status')}
                    </th>
                    <th className="py-sm px-md text-right">
                      {t('historyPage.columns.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-body-sm">
                  {items.map(({ session, location_name }) => (
                    <tr key={session.id} className="bg-surface hover:bg-canvas-soft/60 transition-colors">
                      <td className="py-sm px-md">
                        <span className="font-mono font-semibold text-ink tracking-wider">
                          {session.parking_code}
                        </span>
                        {session.lost_ticket_recovered && (
                          <div className="mt-0.5">
                            <Badge variant="pending">
                              {t('historyPage.recoveredTag')}
                            </Badge>
                          </div>
                        )}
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
                        {location_name}
                      </td>
                      <td className="py-sm px-md text-caption text-ink-muted">
                        {new Date(session.entry_time).toLocaleString()}
                      </td>
                      <td className="py-sm px-md text-caption text-ink-muted">
                        {session.exit_time
                          ? new Date(session.exit_time).toLocaleString()
                          : '—'}
                      </td>
                      <td className="py-sm px-md">
                        {session.calculated_fee === null ? (
                          <span className="text-caption text-ink-faint">
                            {t('common.status.pending')}
                          </span>
                        ) : session.calculated_fee <= 0 ? (
                          <Badge variant="completed">
                            {t('common.status.free')}
                          </Badge>
                        ) : (
                          <span className="font-medium text-ink">
                            ${Number(session.calculated_fee).toFixed(2)}{' '}
                            <span className="text-caption text-ink-muted">
                              ({t(`common.status.${session.payment_status}`)})
                            </span>
                          </span>
                        )}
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
                      <td className="py-sm px-md text-right space-x-2">
                        {session.status === 'active' && (
                          <Link to="/dashboard/checkout">
                            <Button type="button" variant="primary" size="sm">
                              {t('historyPage.checkoutNowBtn')}
                            </Button>
                          </Link>
                        )}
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

