import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Search,
  KeyRound,
  LifeBuoy,
  Bike,
  Car,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  checkoutService,
  type RecoverableSessionItem,
  type CheckoutCompletionResult,
} from '@/services/checkoutService';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { PaymentMethod, VehicleType } from '@/types';

type CheckoutMode = 'code' | 'recovery';

export function CheckoutPage() {
  const { t } = useTranslation();
  const { business, locations, isPreviewMode } = useAuth();

  const [mode, setMode] = useState<CheckoutMode>('code');

  // 6-Digit Code Lookup State
  const [codeInput, setCodeInput] = useState('');
  const [searchingCode, setSearchingCode] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lockedOut, setLockedOut] = useState(false);
  const [failedCount, setFailedCount] = useState(0);

  // Lost Ticket Recovery Filter State (Section 4)
  const [filterVehicle, setFilterVehicle] = useState<VehicleType | ''>('');
  const [filterDate, setFilterDate] = useState('');
  const [filterHour, setFilterHour] = useState<string>('');
  const [filterLocationId, setFilterLocationId] = useState('');
  const [recoverableList, setRecoverableList] = useState<
    RecoverableSessionItem[]
  >([]);
  const [searchingRecovery, setSearchingRecovery] = useState(false);

  // Selected Active Session for Verification & Checkout
  const [selectedItem, setSelectedItem] =
    useState<RecoverableSessionItem | null>(null);
  const [isRecoveryCheckout, setIsRecoveryCheckout] = useState(false);
  const [recoveryNotes, setRecoveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [waiveFee, setWaiveFee] = useState(false);
  const [visuallyVerified, setVisuallyVerified] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completedResult, setCompletedResult] =
    useState<CheckoutCompletionResult | null>(null);

  // Quick-select active sessions for Preview testing
  const [allActiveSessions, setAllActiveSessions] = useState<
    RecoverableSessionItem[]
  >([]);

  const loadActiveSessions = useCallback(async () => {
    if (!business) return;
    const items = await checkoutService.searchRecoverableSessions({
      businessId: business.id,
    });
    setAllActiveSessions(items);
  }, [business]);

  useEffect(() => {
    loadActiveSessions();
  }, [loadActiveSessions]);

  const handleCodeLookup = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    if (!business) return;
    const targetCode = (overrideCode ?? codeInput).trim();
    if (targetCode.length !== 6) return;

    setSearchingCode(true);
    setLookupError(null);
    setSelectedItem(null);
    setCompletedResult(null);

    try {
      const res = await checkoutService.lookupParkingCode(
        business.id,
        targetCode
      );
      if (res.locked_out) {
        setLockedOut(true);
        setFailedCount(res.failed_attempts || 5);
        return;
      }
      setLockedOut(false);

      if (!res.found || !res.session || !res.fee_calculation) {
        setFailedCount(res.failed_attempts || 0);
        setLookupError(t('checkoutPage.notFoundMessage'));
        return;
      }

      setSelectedItem({
        session: res.session,
        location_name: res.location_name || 'Main Entrance',
        fee_calculation: res.fee_calculation,
      });
      setIsRecoveryCheckout(false);
      setRecoveryNotes('');
      setWaiveFee(false);
      setVisuallyVerified(false);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setSearchingCode(false);
    }
  };

  const handleSearchLostTickets = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!business) return;
    setSearchingRecovery(true);
    setLookupError(null);
    try {
      const items = await checkoutService.searchRecoverableSessions({
        businessId: business.id,
        vehicleType: filterVehicle,
        entryDate: filterDate || undefined,
        approxHour: filterHour !== '' ? Number(filterHour) : '',
        locationId: filterLocationId || undefined,
      });
      setRecoverableList(items);
    } finally {
      setSearchingRecovery(false);
    }
  };

  useEffect(() => {
    if (mode === 'recovery') {
      handleSearchLostTickets();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handleSelectForRecovery = (item: RecoverableSessionItem) => {
    setSelectedItem(item);
    setIsRecoveryCheckout(true);
    setRecoveryNotes('');
    setWaiveFee(false);
    setVisuallyVerified(false);
    setCompletedResult(null);
  };

  const handleCompleteCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !visuallyVerified || completing) return;
    if (isRecoveryCheckout && !recoveryNotes.trim()) return;

    setCompleting(true);
    setLookupError(null);
    try {
      const result = await checkoutService.completeParkingCheckout({
        sessionId: selectedItem.session.id,
        paymentMethod,
        waiveFee,
        isLostTicketRecovery: isRecoveryCheckout,
        recoveryNotes: isRecoveryCheckout ? recoveryNotes.trim() : undefined,
      });
      setCompletedResult(result);
      setSelectedItem(null);
      setCodeInput('');
      await loadActiveSessions();
      if (mode === 'recovery') {
        await handleSearchLostTickets();
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setCompleting(false);
    }
  };

  const handleResetPreviewLockout = () => {
    checkoutService.resetPreviewLookupLockout();
    setLockedOut(false);
    setFailedCount(0);
    setLookupError(null);
  };

  return (
    <div className="space-y-xl">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-heading-2 text-ink">{t('checkoutPage.title')}</h1>
        <p className="text-body-sm text-ink-muted">
          {t('checkoutPage.subtitle')}
        </p>
      </div>

      {/* Mode Switcher: 6-Digit Code Lookup vs Lost Ticket Recovery */}
      <div className="grid grid-cols-2 w-full sm:inline-flex sm:w-auto gap-1.5 p-1 rounded-lg bg-surface border border-hairline shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <button
          type="button"
          onClick={() => {
            setMode('code');
            setSelectedItem(null);
          }}
          className={cn(
            'inline-flex items-center justify-center gap-2 px-sm sm:px-md py-2.5 sm:py-2 rounded-md text-caption sm:text-body-sm font-semibold transition-all duration-150',
            mode === 'code'
              ? 'bg-primary text-white shadow-sm'
              : 'text-ink-secondary hover:bg-canvas-soft hover:text-ink'
          )}
        >
          <KeyRound className="h-4 w-4 shrink-0" />
          <span className="truncate">{t('checkoutPage.tabs.codeLookup')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('recovery');
            setSelectedItem(null);
          }}
          className={cn(
            'inline-flex items-center justify-center gap-2 px-sm sm:px-md py-2.5 sm:py-2 rounded-md text-caption sm:text-body-sm font-semibold transition-all duration-150',
            mode === 'recovery'
              ? 'bg-primary text-white shadow-sm'
              : 'text-ink-secondary hover:bg-canvas-soft hover:text-ink'
          )}
        >
          <LifeBuoy className="h-4 w-4 shrink-0" />
          <span className="truncate">{t('checkoutPage.tabs.lostTicket')}</span>
        </button>
      </div>

      {/* Completed Checkout Success Banner */}
      {completedResult && (
        <Card
          variant="elevated"
          className="bg-[#eaf8ed] border-[#c3ebd0] flex flex-wrap items-center justify-between gap-md"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#117a27] shrink-0" />
            <div>
              <p className="text-body-sm font-semibold text-[#117a27]">
                {t('checkoutPage.sessionDetails.completedSuccessTitle')}
              </p>
              <p className="text-caption text-[#117a27]">
                {t('checkoutPage.sessionDetails.completedSuccessDesc', {
                  code: completedResult.session.parking_code,
                })}{' '}
                • {completedResult.payment.amount.toFixed(2)}{' '}
                {completedResult.payment.currency} (
                {t(`common.status.${completedResult.payment.status}`)})
              </p>
            </div>
          </div>

          <Link
            to={`/receipt/${completedResult.session.receipt_token}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button type="button" variant="utility" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              {t('checkoutPage.sessionDetails.viewCompletedReceiptBtn')}
            </Button>
          </Link>
        </Card>
      )}

      {/* Brute-Force Security Lockout Alert */}
      {lockedOut && (
        <Card
          variant="elevated"
          className="bg-[#fdeceb] border-[#f9c6c3] flex flex-wrap items-center justify-between gap-md"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-6 w-6 text-[#b3261e] shrink-0" />
            <div>
              <p className="text-body-sm font-semibold text-[#b3261e]">
                {t('checkoutPage.lockoutTitle')}
              </p>
              <p className="text-caption text-[#b3261e]">
                {t('checkoutPage.lockoutMessage', { count: failedCount })}
              </p>
            </div>
          </div>
          {isPreviewMode && (
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={handleResetPreviewLockout}
            >
              {t('checkoutPage.resetPreviewLockoutBtn')}
            </Button>
          )}
        </Card>
      )}

      {/* ====================================================================
          MODE 1: 6-DIGIT CODE LOOKUP
         ==================================================================== */}
      {mode === 'code' && (
        <Card variant="elevated">
          <CardContent className="space-y-md">
            <form
              onSubmit={(e) => handleCodeLookup(e)}
              className="flex flex-col sm:flex-row sm:items-end gap-md max-w-xl"
            >
              <div className="flex-1">
                <Label htmlFor="parkingCodeInput">
                  {t('checkoutPage.codeInputLabel')}
                </Label>
                <Input
                  id="parkingCodeInput"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={codeInput}
                  onChange={(e) =>
                    setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder={t('checkoutPage.codeInputPlaceholder')}
                  className="font-mono text-[28px] sm:text-[32px] font-bold text-center tracking-[0.28em] min-h-[58px]"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full sm:w-auto min-h-[54px]"
                disabled={searchingCode || codeInput.length !== 6 || lockedOut}
              >
                <Search className="h-4 w-4" />
                {searchingCode
                  ? t('checkoutPage.searching')
                  : t('checkoutPage.searchBtn')}
              </Button>
            </form>

            {lookupError && (
              <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] flex items-center gap-2 text-caption text-[#b3261e] max-w-xl">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{lookupError}</span>
              </div>
            )}

            {/* Quick-Select Active Parked Vehicles in Preview Mode */}
            {isPreviewMode && (
              <div className="pt-md border-t border-hairline space-y-2">
                <p className="text-eyebrow text-ink-muted">
                  {t('checkoutPage.activeSessionsQuickSelect')}
                </p>
                {allActiveSessions.length === 0 ? (
                  <p className="text-caption text-ink-faint">
                    {t('checkoutPage.noActiveSessionsHint')}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allActiveSessions.map((item) => (
                      <Button
                        key={item.session.id}
                        type="button"
                        variant="utility"
                        size="sm"
                        onClick={() => {
                          setCodeInput(item.session.parking_code);
                          handleCodeLookup(undefined, item.session.parking_code);
                        }}
                      >
                        {item.session.vehicle_type === 'motorcycle' ? (
                          <Bike className="h-3.5 w-3.5 text-accent-teal" />
                        ) : (
                          <Car className="h-3.5 w-3.5 text-primary" />
                        )}
                        <span className="font-mono font-semibold">
                          {item.session.parking_code}
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ====================================================================
          MODE 2: LOST PARKING TICKET RECOVERY (Section 4)
         ==================================================================== */}
      {mode === 'recovery' && (
        <div className="space-y-lg">
          <Card variant="elevated">
            <CardHeader>
              <CardTitle>{t('checkoutPage.lostTicket.title')}</CardTitle>
              <CardDescription>
                {t('checkoutPage.lostTicket.subtitle')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSearchLostTickets}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-md items-end"
              >
                <div>
                  <Label>{t('checkoutPage.lostTicket.vehicleFilterLabel')}</Label>
                  <Select
                    value={filterVehicle}
                    onChange={(e) =>
                      setFilterVehicle(e.target.value as VehicleType | '')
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
                  <Label>{t('checkoutPage.lostTicket.dateFilterLabel')}</Label>
                  <Input
                    type="date"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                  />
                </div>

                <div>
                  <Label>{t('checkoutPage.lostTicket.hourFilterLabel')}</Label>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    value={filterHour}
                    onChange={(e) => setFilterHour(e.target.value)}
                    placeholder={t('checkoutPage.lostTicket.hourPlaceholder')}
                  />
                </div>

                <div>
                  <Label>{t('checkoutPage.lostTicket.locationFilterLabel')}</Label>
                  <Select
                    value={filterLocationId}
                    onChange={(e) => setFilterLocationId(e.target.value)}
                  >
                    <option value="">{t('common.all')}</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  disabled={searchingRecovery}
                >
                  <Search className="h-4 w-4" />
                  {t('checkoutPage.lostTicket.searchActiveBtn')}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Matching Recoverable Active Sessions Table */}
          <Card variant="default" className="p-0 overflow-hidden">
            <div className="p-lg border-b border-hairline">
              <h2 className="text-heading-3 text-ink">
                {t('checkoutPage.lostTicket.matchingSessionsTitle', {
                  count: recoverableList.length,
                })}
              </h2>
            </div>

            {recoverableList.length === 0 ? (
              <div className="p-xl text-center text-body-sm text-ink-muted">
                {t('checkoutPage.lostTicket.noMatchingSessions')}
              </div>
            ) : (
              <>
                {/* Mobile Recovery Cards (< md) */}
                <div className="md:hidden divide-y divide-hairline">
                  {recoverableList.map((item) => (
                    <div key={item.session.id} className="p-md space-y-2.5 bg-surface">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-8 w-8 rounded-md inline-flex items-center justify-center shrink-0 ${
                              item.session.vehicle_type === 'motorcycle'
                                ? 'sticker-teal'
                                : 'sticker-blue'
                            }`}
                          >
                            {item.session.vehicle_type === 'motorcycle' ? (
                              <Bike className="h-4 w-4" />
                            ) : (
                              <Car className="h-4 w-4" />
                            )}
                          </span>
                          <span className="font-mono font-bold text-ink tracking-widest px-2 py-0.5 rounded-md bg-canvas-soft border border-hairline">
                            {item.session.parking_code}
                          </span>
                        </div>
                        <span className="font-semibold text-primary text-body-sm">
                          {item.fee_calculation.calculated_fee <= 0
                            ? t('common.status.free')
                            : `${item.fee_calculation.calculated_fee.toFixed(
                                2
                              )} ${item.fee_calculation.currency}`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-caption text-ink-muted">
                        <span className="truncate">{item.location_name}</span>
                        <span className="shrink-0">
                          {new Date(item.session.entry_time).toLocaleString()}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="w-full min-h-[42px]"
                        onClick={() => handleSelectForRecovery(item)}
                      >
                        {t('checkoutPage.lostTicket.selectForRecoveryBtn')}
                      </Button>
                    </div>
                  ))}
                </div>

                {/* Desktop Recovery Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                        <th className="py-sm px-md">
                          {t('checkoutPage.sessionDetails.parkingCode')}
                        </th>
                        <th className="py-sm px-md">
                          {t('checkoutPage.sessionDetails.vehicleType')}
                        </th>
                        <th className="py-sm px-md">
                          {t('checkoutPage.sessionDetails.location')}
                        </th>
                        <th className="py-sm px-md">
                          {t('checkoutPage.sessionDetails.entryTime')}
                        </th>
                        <th className="py-sm px-md">
                          {t('checkoutPage.sessionDetails.calculatedFee')}
                        </th>
                        <th className="py-sm px-md text-right">
                          {t('common.actions')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-body-sm">
                      {recoverableList.map((item) => (
                        <tr key={item.session.id} className="bg-surface">
                          <td className="py-sm px-md font-mono font-semibold text-ink">
                            {item.session.parking_code}
                          </td>
                          <td className="py-sm px-md">
                            <span className="inline-flex items-center gap-1.5">
                              {item.session.vehicle_type === 'motorcycle' ? (
                                <Bike className="h-4 w-4 text-accent-teal" />
                              ) : (
                                <Car className="h-4 w-4 text-primary" />
                              )}
                              {t(`common.vehicles.${item.session.vehicle_type}`)}
                            </span>
                          </td>
                          <td className="py-sm px-md text-ink-secondary">
                            {item.location_name}
                          </td>
                          <td className="py-sm px-md text-caption text-ink-muted">
                            {new Date(item.session.entry_time).toLocaleString()}
                          </td>
                          <td className="py-sm px-md font-medium text-ink">
                            {item.fee_calculation.calculated_fee <= 0
                              ? t('common.status.free')
                              : `${item.fee_calculation.calculated_fee.toFixed(
                                  2
                                )} ${item.fee_calculation.currency}`}
                          </td>
                          <td className="py-sm px-md text-right">
                            <Button
                              type="button"
                              variant="utility"
                              size="sm"
                              onClick={() => handleSelectForRecovery(item)}
                            >
                              {t('checkoutPage.lostTicket.selectForRecoveryBtn')}
                            </Button>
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
      )}

      {/* ====================================================================
          ACTIVE SESSION VERIFICATION & PAYMENT COMPLETION CARD
         ==================================================================== */}
      {selectedItem && (
        <Card variant="modal" className="max-w-2xl space-y-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-md">
            <div>
              <h2 className="text-heading-3 text-ink">
                {t('checkoutPage.sessionDetails.title')}
              </h2>
              <p className="text-caption text-ink-muted">
                #{selectedItem.session.id.slice(0, 8).toUpperCase()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isRecoveryCheckout && (
                <Badge variant="pending">
                  {t('checkoutPage.lostTicket.recoveryModeBadge')}
                </Badge>
              )}
              <Badge variant="active">{t('common.status.active')}</Badge>
            </div>
          </div>

          {/* Session Details Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md p-md rounded-md bg-canvas-soft border border-hairline text-body-sm">
            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.parkingCode')}
              </p>
              <p className="text-heading-3 font-mono tracking-wider text-ink">
                {selectedItem.session.parking_code}
              </p>
            </div>

            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.vehicleType')}
              </p>
              <p className="text-title inline-flex items-center gap-1.5 text-ink">
                {selectedItem.session.vehicle_type === 'motorcycle' ? (
                  <Bike className="h-5 w-5 text-accent-teal" />
                ) : (
                  <Car className="h-5 w-5 text-primary" />
                )}
                {t(`common.vehicles.${selectedItem.session.vehicle_type}`)}
              </p>
            </div>

            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.entryDate')} &{' '}
                {t('checkoutPage.sessionDetails.entryTime')}
              </p>
              <p className="font-medium text-ink">
                {new Date(selectedItem.session.entry_time).toLocaleString()}
              </p>
            </div>

            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.location')}
              </p>
              <p className="font-medium text-ink">{selectedItem.location_name}</p>
            </div>

            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.duration')}
              </p>
              <p className="font-medium text-ink">
                {selectedItem.fee_calculation.duration_minutes}{' '}
                {t('checkoutPage.sessionDetails.minutesUnit')} (
                {selectedItem.fee_calculation.billable_hours}h)
              </p>
            </div>

            <div>
              <p className="text-caption text-ink-muted">
                {t('checkoutPage.sessionDetails.calculatedFee')}
              </p>
              <p className="text-heading-3 text-primary">
                {selectedItem.fee_calculation.calculated_fee <= 0 || waiveFee
                  ? t('common.status.free')
                  : `${selectedItem.fee_calculation.calculated_fee.toFixed(
                      2
                    )} ${selectedItem.fee_calculation.currency}`}
              </p>
            </div>
          </div>

          {/* Payment & Confirmation Form */}
          <form onSubmit={handleCompleteCheckout} className="space-y-md">
            {selectedItem.fee_calculation.calculated_fee > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md items-center">
                <div>
                  <Label htmlFor="paymentMethod">
                    {t('checkoutPage.sessionDetails.paymentMethodLabel')}
                  </Label>
                  <Select
                    id="paymentMethod"
                    value={paymentMethod}
                    disabled={waiveFee}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as PaymentMethod)
                    }
                  >
                    <option value="cash">
                      {t('common.paymentMethods.cash')}
                    </option>
                    <option value="bank_transfer">
                      {t('common.paymentMethods.bank_transfer')}
                    </option>
                    <option value="other">
                      {t('common.paymentMethods.other')}
                    </option>
                  </Select>
                </div>

                <label className="inline-flex items-center gap-2 text-body-sm text-ink-secondary cursor-pointer pt-5">
                  <input
                    type="checkbox"
                    checked={waiveFee}
                    onChange={(e) => setWaiveFee(e.target.checked)}
                    className="h-4 w-4 rounded-xs border-[#dddddd] text-primary focus:ring-primary"
                  />
                  <span>{t('checkoutPage.sessionDetails.waiveFeeCheckbox')}</span>
                </label>
              </div>
            )}

            {/* Mandatory Audit Note for Lost Ticket Recovery (Section 4) */}
            {isRecoveryCheckout && (
              <div>
                <Label htmlFor="recoveryNotes">
                  {t('checkoutPage.lostTicket.recoveryNotesLabel')} *
                </Label>
                <Input
                  id="recoveryNotes"
                  required
                  value={recoveryNotes}
                  onChange={(e) => setRecoveryNotes(e.target.value)}
                  placeholder={t(
                    'checkoutPage.lostTicket.recoveryNotesPlaceholder'
                  )}
                />
              </div>
            )}

            {/* Mandatory Staff Visual Verification Checkbox */}
            <label className="flex items-start gap-2.5 p-sm rounded-xs bg-canvas-soft border border-hairline cursor-pointer text-body-sm text-ink">
              <input
                type="checkbox"
                required
                checked={visuallyVerified}
                onChange={(e) => setVisuallyVerified(e.target.checked)}
                className="h-4 w-4 mt-0.5 rounded-xs border-[#dddddd] text-primary focus:ring-primary"
              />
              <span>
                {t('checkoutPage.sessionDetails.visualVerifyCheckbox')}
              </span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-xs">
              <Button
                type="button"
                variant="utility"
                className="w-full sm:w-auto min-h-[46px]"
                onClick={() => setSelectedItem(null)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                className="w-full sm:w-auto min-h-[48px]"
                disabled={
                  !visuallyVerified ||
                  completing ||
                  (isRecoveryCheckout && !recoveryNotes.trim())
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                {completing
                  ? t('checkoutPage.sessionDetails.completing')
                  : t('checkoutPage.sessionDetails.completeCheckoutBtn')}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

