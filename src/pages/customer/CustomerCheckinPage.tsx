import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  MapPin,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  Bike,
  Car,
  Clock,
  ShieldCheck,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import {
  customerService,
  type ValidatedQrResponse,
  type GpsVerificationResponse,
  type CustomerRequestStatusResponse,
  type PublicRateSummary,
} from '@/services/customerService';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { CustomerReceiptCard } from '@/components/customer/CustomerReceiptCard';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types';

type CheckinStep = 'welcome' | 'location' | 'vehicle' | 'waiting' | 'receipt';

const RECEIPT_TOKEN_STORAGE_PREFIX = 'qr_ticket_receipt_token_';

export function CustomerCheckinPage() {
  const { qrToken = '', receiptToken: urlReceiptToken } = useParams<{
    qrToken: string;
    receiptToken?: string;
  }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const [loadingQr, setLoadingQr] = useState(true);
  const [qrInfo, setQrInfo] = useState<ValidatedQrResponse | null>(null);
  const [step, setStep] = useState<CheckinStep>(urlReceiptToken ? 'waiting' : 'welcome');

  // Step 2: GPS Verification State
  const [verifyingGps, setVerifyingGps] = useState(false);
  const [gpsResult, setGpsResult] = useState<GpsVerificationResponse | null>(null);
  const [gpsErrorKey, setGpsErrorKey] = useState<string | null>(null);
  const [verifiedCoords, setVerifiedCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);

  // Step 3: Vehicle Selection State
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>('motorcycle');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Step 4: Waiting / Request Status State
  const [activeReceiptToken, setActiveReceiptToken] = useState<string | null>(
    urlReceiptToken || null
  );
  const [requestStatus, setRequestStatus] =
    useState<CustomerRequestStatusResponse | null>(null);

  // 1. Validate QR Token on Mount
  useEffect(() => {
    let mounted = true;
    async function init() {
      setLoadingQr(true);
      try {
        const res = await customerService.validateParkingQr(qrToken);
        if (!mounted) return;
        setQrInfo(res);

        // Apply business preferred language if user hasn't explicitly chosen one
        if (
          res.valid &&
          res.preferred_language &&
          !localStorage.getItem('qr_ticket_lang')
        ) {
          i18n.changeLanguage(res.preferred_language);
        }

        // Check if customer already has an active receipt token for this QR
        const savedToken =
          urlReceiptToken ||
          localStorage.getItem(`${RECEIPT_TOKEN_STORAGE_PREFIX}${qrToken}`);

        if (res.valid && savedToken) {
          const statusRes = await customerService.getCustomerRequestStatus(savedToken);
          if (!mounted) return;
          if (statusRes.found) {
            setActiveReceiptToken(savedToken);
            setRequestStatus(statusRes);
            if (statusRes.request_status === 'approved' && statusRes.session) {
              setStep('receipt');
            } else if (statusRes.request_status === 'pending') {
              setStep('waiting');
            }
          }
        }
      } finally {
        if (mounted) setLoadingQr(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [qrToken, urlReceiptToken, i18n]);

  // Poll request status and listen for cross-tab storage updates while waiting or viewing receipt
  const refreshRequestStatus = useCallback(async () => {
    if (!activeReceiptToken) return;
    const statusRes = await customerService.getCustomerRequestStatus(activeReceiptToken);
    if (statusRes.found) {
      setRequestStatus(statusRes);
      if (statusRes.request_status === 'approved' && statusRes.session) {
        setStep('receipt');
      }
    }
  }, [activeReceiptToken]);

  useEffect(() => {
    if ((step !== 'waiting' && step !== 'receipt') || !activeReceiptToken) return;
    refreshRequestStatus();
    const timer = setInterval(refreshRequestStatus, 2500);
    const onStorage = () => refreshRequestStatus();
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [step, activeReceiptToken, refreshRequestStatus]);

  // Execute server-side GPS verification with coordinates
  const runServerLocationCheck = async (
    lat: number,
    lng: number,
    accuracy: number
  ) => {
    setVerifyingGps(true);
    setGpsErrorKey(null);
    try {
      const res = await customerService.verifyCustomerLocation({
        qrToken,
        customerLat: lat,
        customerLng: lng,
        accuracyMeters: accuracy,
      });
      setGpsResult(res);
      if (res.verified) {
        setVerifiedCoords({ lat, lng, accuracy });
      } else if (res.error_code === 'OUTSIDE_RADIUS') {
        setGpsErrorKey('customer.location.outsideRadius');
      } else if (res.error_code === 'POOR_ACCURACY') {
        setGpsErrorKey('customer.location.poorAccuracy');
      } else {
        setGpsErrorKey('customer.location.genericError');
      }
    } catch {
      setGpsErrorKey('customer.location.genericError');
    } finally {
      setVerifyingGps(false);
    }
  };

  // Real Browser Geolocation API request
  const handleVerifyBrowserLocation = () => {
    if (!navigator.geolocation) {
      setGpsErrorKey('customer.location.genericError');
      return;
    }
    setVerifyingGps(true);
    setGpsErrorKey(null);
    setGpsResult(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        runServerLocationCheck(
          position.coords.latitude,
          position.coords.longitude,
          position.coords.accuracy
        );
      },
      (err) => {
        setVerifyingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsErrorKey('customer.location.permissionDenied');
        } else {
          setGpsErrorKey('customer.location.genericError');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  // Desktop Preview GPS Simulator helper (only shown in Local Preview Mode)
  const handleSimulateGps = (mode: 'inside' | 'outside' | 'poor') => {
    const baseLat = qrInfo?.preview_anchor_lat ?? 11.5564;
    const baseLng = qrInfo?.preview_anchor_lng ?? 104.9282;

    if (mode === 'inside') {
      // ~12 meters offset
      runServerLocationCheck(baseLat + 0.0001, baseLng, 15);
    } else if (mode === 'outside') {
      // ~450 meters offset
      runServerLocationCheck(baseLat + 0.004, baseLng, 18);
    } else {
      // Poor GPS accuracy (±420m > 300m threshold)
      runServerLocationCheck(baseLat, baseLng, 420);
    }
  };

  // Submit Parking Request (Step 3 -> Step 4)
  const handleSubmitRequest = async () => {
    if (!verifiedCoords || submittingRequest) return;
    setSubmittingRequest(true);
    setSubmitError(null);
    try {
      const existingToken = localStorage.getItem(
        `${RECEIPT_TOKEN_STORAGE_PREFIX}${qrToken}`
      );
      const created = await customerService.createParkingRequest({
        qrToken,
        vehicleType: selectedVehicle,
        customerLat: verifiedCoords.lat,
        customerLng: verifiedCoords.lng,
        accuracyMeters: verifiedCoords.accuracy,
        existingReceiptToken: existingToken,
      });

      localStorage.setItem(
        `${RECEIPT_TOKEN_STORAGE_PREFIX}${qrToken}`,
        created.receipt_token
      );
      setActiveReceiptToken(created.receipt_token);
      const statusRes = await customerService.getCustomerRequestStatus(
        created.receipt_token
      );
      setRequestStatus(statusRes);
      setStep('waiting');
      navigate(`/checkin/${qrToken}/status/${created.receipt_token}`, {
        replace: true,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit request'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleStartNewRequest = () => {
    localStorage.removeItem(`${RECEIPT_TOKEN_STORAGE_PREFIX}${qrToken}`);
    setActiveReceiptToken(null);
    setRequestStatus(null);
    setStep('vehicle');
    navigate(`/checkin/${qrToken}`, { replace: true });
  };

  const formatRateLabel = (rate?: PublicRateSummary) => {
    if (!rate || rate.pricing_type === 'free' || rate.base_price === 0) {
      return t('customer.vehicle.freeLabel');
    }
    if (rate.pricing_type === 'fixed') {
      return t('customer.vehicle.fixedRateLabel', {
        price: rate.base_price,
        currency: rate.currency,
      });
    }
    if (rate.pricing_type === 'hourly') {
      return t('customer.vehicle.hourlyRateLabel', {
        price: rate.base_price,
        currency: rate.currency,
      });
    }
    return t('customer.vehicle.dailyRateLabel', {
      price: rate.base_price,
      currency: rate.currency,
    });
  };

  const motoRate = qrInfo?.rates?.find((r) => r.vehicle_type === 'motorcycle');
  const carRate = qrInfo?.rates?.find((r) => r.vehicle_type === 'car');

  return (
    <div className="min-h-screen bg-notion-dots text-ink flex flex-col">
      {/* Sticky Mobile-First Top Bar */}
      <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-md border-b border-hairline px-md py-2.5 pt-safe">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-md bg-primary flex items-center justify-center text-white shrink-0 shadow-[0_2px_6px_rgba(0,117,222,0.28)]">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-body-md font-bold text-ink truncate">
              {qrInfo?.business_name || t('app.name')}
            </span>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      {/* Main Mobile Container */}
      <main className="flex-1 w-full max-w-lg mx-auto px-md py-md sm:py-lg pb-safe flex flex-col justify-between">
        {loadingQr ? (
          <Card variant="elevated" className="text-center py-xxl space-y-sm">
            <RefreshCw className="h-6 w-6 text-primary animate-spin mx-auto" />
            <p className="text-body-sm text-ink-muted">{t('common.loading')}</p>
          </Card>
        ) : !qrInfo || !qrInfo.valid ? (
          /* Invalid or Revoked QR Code State */
          <Card variant="elevated" className="space-y-md text-center py-xl">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#fdeceb] text-[#b3261e] flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <Badge variant="rejected">{qrInfo?.error_code || 'INVALID_QR'}</Badge>
            <h1 className="text-heading-3 text-ink">
              {t('customer.qrError.title')}
            </h1>
            <p className="text-body-sm text-ink-secondary">
              {qrInfo?.error_code === 'REVOKED_QR'
                ? t('customer.qrError.revoked')
                : qrInfo?.error_code === 'INACTIVE_LOCATION'
                ? t('customer.qrError.inactiveLocation')
                : qrInfo?.error_code === 'INACTIVE_BUSINESS'
                ? t('customer.qrError.inactiveBusiness')
                : t('customer.qrError.invalid')}
            </p>
          </Card>
        ) : (
          <div className="space-y-md animate-fade-up">
            {/* Step Progress Eyebrow + 4-Segment Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="default">{t(`customer.steps.${step}`)}</Badge>
                <span className="text-caption font-medium text-ink-muted truncate max-w-[200px]">
                  {qrInfo.location_name}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['welcome', 'location', 'vehicle', 'waiting'] as const).map(
                  (s, idx) => {
                    const order = {
                      welcome: 0,
                      location: 1,
                      vehicle: 2,
                      waiting: 3,
                      receipt: 4,
                    };
                    const active = order[step] >= idx;
                    return (
                      <div
                        key={s}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          active ? 'bg-primary' : 'bg-hairline'
                        }`}
                      />
                    );
                  }
                )}
              </div>
            </div>

            {/* ============================================================
                PAGE 1: PARKING WELCOME
               ============================================================ */}
            {step === 'welcome' && (
              <Card variant="modal" className="space-y-lg">
                <div className="space-y-2">
                  <p className="text-eyebrow uppercase text-primary tracking-wider">
                    {t('customer.welcome.welcomeTo')}
                  </p>
                  <h1 className="text-heading-2 text-ink">
                    {qrInfo.business_name}
                  </h1>
                  <div className="flex items-center gap-1.5 text-caption text-ink-muted">
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      {qrInfo.location_name} — {qrInfo.location_address}
                    </span>
                  </div>
                </div>

                <p className="text-body-sm text-ink-secondary">
                  {t('customer.welcome.subtitle')}
                </p>

                {/* 3 Simple Instructions with Notion Multi-Color Stickers */}
                <div className="space-y-2.5">
                  <div className="p-sm rounded-lg bg-canvas-soft border border-hairline flex items-start gap-3">
                    <div className="h-8 w-8 rounded-md sticker-blue flex items-center justify-center shrink-0 mt-0.5">
                      <Navigation className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-body-sm font-semibold text-ink">
                        {t('customer.welcome.step1Title')}
                      </p>
                      <p className="text-caption text-ink-muted">
                        {t('customer.welcome.step1Desc')}
                      </p>
                    </div>
                  </div>

                  <div className="p-sm rounded-lg bg-canvas-soft border border-hairline flex items-start gap-3">
                    <div className="h-8 w-8 rounded-md sticker-teal flex items-center justify-center shrink-0 mt-0.5">
                      <Bike className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-body-sm font-semibold text-ink">
                        {t('customer.welcome.step2Title')}
                      </p>
                      <p className="text-caption text-ink-muted">
                        {t('customer.welcome.step2Desc')}
                      </p>
                    </div>
                  </div>

                  <div className="p-sm rounded-lg bg-canvas-soft border border-hairline flex items-start gap-3">
                    <div className="h-8 w-8 rounded-md sticker-green flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-body-sm font-semibold text-ink">
                        {t('customer.welcome.step3Title')}
                      </p>
                      <p className="text-caption text-ink-muted">
                        {t('customer.welcome.step3Desc')}
                      </p>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={() => setStep('location')}
                >
                  {t('customer.welcome.startCheckinBtn')}
                </Button>
              </Card>
            )}

            {/* ============================================================
                PAGE 2: LOCATION VERIFICATION
               ============================================================ */}
            {step === 'location' && (
              <Card variant="modal" className="space-y-lg">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setStep('welcome')}
                    className="inline-flex items-center gap-1 text-caption text-ink-muted hover:text-ink py-1 mb-1"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {t('common.back')}
                  </button>

                  {/* Visual GPS Radar Ring */}
                  <div className="py-sm flex justify-center">
                    <div className="relative flex items-center justify-center h-20 w-20">
                      {verifyingGps && (
                        <span className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                      )}
                      <div
                        className={cn(
                          'relative h-16 w-16 rounded-2xl flex items-center justify-center transition-all shadow-soft',
                          gpsResult?.verified
                            ? 'sticker-green'
                            : gpsErrorKey
                            ? 'bg-[#fdeceb] text-[#b3261e] border border-[#f9c6c3]'
                            : 'sticker-blue'
                        )}
                      >
                        {gpsResult?.verified ? (
                          <CheckCircle2 className="h-8 w-8" />
                        ) : gpsErrorKey ? (
                          <AlertTriangle className="h-8 w-8" />
                        ) : (
                          <Navigation
                            className={cn('h-8 w-8', verifyingGps && 'animate-pulse')}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <h1 className="text-heading-2 text-ink text-center">
                    {t('customer.location.title')}
                  </h1>
                  <p className="text-body-sm text-ink-secondary text-center">
                    {t('customer.location.explanation', {
                      radius: qrInfo.allowed_radius_meters,
                      location: qrInfo.location_name,
                    })}
                  </p>
                  <p className="text-caption text-ink-faint text-center">
                    {t('customer.location.privacyNote')}
                  </p>
                </div>

                {/* Verification Status Feedback */}
                {gpsResult?.verified && (
                  <div className="p-md rounded-md bg-[#eaf8ed] border border-[#c3ebd0] space-y-1.5">
                    <div className="flex items-center gap-2 text-[#117a27] font-semibold text-body-sm">
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                      <span>{t('customer.location.verifiedTitle')}</span>
                    </div>
                    <p className="text-caption text-[#117a27]">
                      {t('customer.location.verifiedDetail', {
                        distance: gpsResult.distance_meters,
                        radius: gpsResult.allowed_radius_meters,
                        accuracy: gpsResult.accuracy_meters,
                      })}
                    </p>
                  </div>
                )}

                {gpsErrorKey && !gpsResult?.verified && (
                  <div className="p-md rounded-md bg-[#fdeceb] border border-[#f9c6c3] space-y-1.5">
                    <div className="flex items-center gap-2 text-[#b3261e] font-semibold text-body-sm">
                      <AlertTriangle className="h-5 w-5 shrink-0" />
                      <span>{t('customer.location.failedTitle')}</span>
                    </div>
                    <p className="text-caption text-[#b3261e]">
                      {t(gpsErrorKey, {
                        distance: gpsResult?.distance_meters ?? '—',
                        radius:
                          gpsResult?.allowed_radius_meters ??
                          qrInfo.allowed_radius_meters,
                        accuracy: gpsResult?.accuracy_meters ?? '—',
                      })}
                    </p>
                  </div>
                )}

                {/* Primary Actions */}
                {gpsResult?.verified ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    onClick={() => setStep('vehicle')}
                  >
                    {t('common.continue')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    onClick={handleVerifyBrowserLocation}
                    disabled={verifyingGps}
                  >
                    <Navigation className="h-4 w-4" />
                    {verifyingGps
                      ? t('customer.location.verifying')
                      : gpsErrorKey
                      ? t('common.retry')
                      : t('customer.location.verifyBtn')}
                  </Button>
                )}

                {/* Desktop Preview GPS Simulator (Local Preview Mode Only) */}
                {!isSupabaseConfigured && (
                  <div className="pt-md border-t border-hairline space-y-2">
                    <p className="text-eyebrow text-ink-muted">
                      {t('customer.location.previewSimulatorLabel')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Button
                        type="button"
                        variant="utility"
                        size="sm"
                        onClick={() => handleSimulateGps('inside')}
                      >
                        {t('customer.location.simulateInsideBtn')}
                      </Button>
                      <Button
                        type="button"
                        variant="utility"
                        size="sm"
                        onClick={() => handleSimulateGps('outside')}
                      >
                        {t('customer.location.simulateOutsideBtn')}
                      </Button>
                      <Button
                        type="button"
                        variant="utility"
                        size="sm"
                        onClick={() => handleSimulateGps('poor')}
                      >
                        {t('customer.location.simulatePoorGpsBtn')}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}

            {/* ============================================================
                PAGE 3: VEHICLE SELECTION
               ============================================================ */}
            {step === 'vehicle' && (
              <Card variant="elevated" className="space-y-lg">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setStep('location')}
                    className="inline-flex items-center gap-1 text-caption text-ink-muted hover:text-ink mb-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.back')}
                  </button>
                  <h1 className="text-heading-2 text-ink">
                    {t('customer.vehicle.title')}
                  </h1>
                  <p className="text-body-sm text-ink-secondary">
                    {t('customer.vehicle.subtitle')}
                  </p>
                </div>

                {submitError && (
                  <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
                    {submitError}
                  </div>
                )}

                {/* Two Large Mobile-Friendly Selection Cards: Motorcycle & Car */}
                <div className="grid grid-cols-1 gap-sm sm:gap-md">
                  <button
                    type="button"
                    onClick={() => setSelectedVehicle('motorcycle')}
                    className={cn(
                      'w-full text-left p-md sm:p-lg rounded-xl border transition-all active:scale-[0.98] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
                      selectedVehicle === 'motorcycle'
                        ? 'bg-[#ebf5fe]/60 border-2 border-primary shadow-soft'
                        : 'bg-surface border-hairline hover:bg-canvas-soft/60'
                    )}
                  >
                    <div className="flex items-center gap-md">
                      <div
                        className={cn(
                          'h-12 w-12 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                          selectedVehicle === 'motorcycle'
                            ? 'bg-primary text-white shadow-sm'
                            : 'sticker-teal'
                        )}
                      >
                        <Bike className="h-6 w-6" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-title text-ink">
                          {t('common.vehicles.motorcycle')}
                        </p>
                        <p className="text-caption text-ink-muted">
                          {t('customer.vehicle.motorcycleDesc')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-[64px] sm:pl-0">
                      <Badge
                        variant={
                          selectedVehicle === 'motorcycle' ? 'default' : 'completed'
                        }
                      >
                        {formatRateLabel(motoRate)}
                      </Badge>
                      {selectedVehicle === 'motorcycle' && (
                        <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedVehicle('car')}
                    className={cn(
                      'w-full text-left p-md sm:p-lg rounded-xl border transition-all active:scale-[0.98] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
                      selectedVehicle === 'car'
                        ? 'bg-[#ebf5fe]/60 border-2 border-primary shadow-soft'
                        : 'bg-surface border-hairline hover:bg-canvas-soft/60'
                    )}
                  >
                    <div className="flex items-center gap-md">
                      <div
                        className={cn(
                          'h-12 w-12 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                          selectedVehicle === 'car'
                            ? 'bg-primary text-white shadow-sm'
                            : 'sticker-blue'
                        )}
                      >
                        <Car className="h-6 w-6" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-title text-ink">
                          {t('common.vehicles.car')}
                        </p>
                        <p className="text-caption text-ink-muted">
                          {t('customer.vehicle.carDesc')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-[64px] sm:pl-0">
                      <Badge
                        variant={selectedVehicle === 'car' ? 'default' : 'completed'}
                      >
                        {formatRateLabel(carRate)}
                      </Badge>
                      {selectedVehicle === 'car' && (
                        <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                      )}
                    </div>
                  </button>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full min-h-[54px]"
                  onClick={handleSubmitRequest}
                  disabled={submittingRequest}
                >
                  {submittingRequest
                    ? t('customer.vehicle.submitting')
                    : t('customer.vehicle.submitRequestBtn')}
                </Button>
              </Card>
            )}

            {/* ============================================================
                PAGE 4: REQUEST SUBMITTED (Waiting for Staff Approval)
               ============================================================ */}
            {step === 'waiting' && (
              <Card variant="elevated" className="space-y-lg">
                {requestStatus?.request_status === 'rejected' ? (
                  <div className="space-y-md text-center py-md">
                    <div className="mx-auto h-12 w-12 rounded-full bg-[#fdeceb] text-[#b3261e] flex items-center justify-center">
                      <AlertTriangle className="h-6 w-6" />
                    </div>
                    <Badge variant="rejected">{t('common.status.rejected')}</Badge>
                    <h1 className="text-heading-2 text-ink">
                      {t('customer.waiting.rejectedTitle')}
                    </h1>
                    <p className="text-body-sm text-ink-secondary">
                      {t('customer.waiting.rejectedSubtitle')}
                    </p>
                    {requestStatus.rejection_reason && (
                      <div className="p-sm rounded-xs bg-canvas-soft border border-hairline text-caption text-ink">
                        <span className="font-semibold">
                          {t('customer.waiting.rejectionReasonLabel')}:{' '}
                        </span>
                        {requestStatus.rejection_reason}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      className="w-full"
                      onClick={handleStartNewRequest}
                    >
                      {t('customer.waiting.startNewRequestBtn')}
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="text-center space-y-2.5 pt-xs">
                      <div className="relative mx-auto h-16 w-16 flex items-center justify-center">
                        <span className="absolute inset-0 rounded-full bg-accent-orange/20 animate-ping" />
                        <div className="relative h-14 w-14 rounded-2xl sticker-orange flex items-center justify-center shadow-soft">
                          <Clock className="h-7 w-7 animate-pulse" />
                        </div>
                      </div>
                      <Badge variant="pending">
                        {t('customer.waiting.badge')} • {t('common.status.pending')}
                      </Badge>
                      <h1 className="text-heading-2 text-ink">
                        {t('customer.waiting.title')}
                      </h1>
                      <p className="text-body-sm text-ink-secondary">
                        {t('customer.waiting.subtitle')}
                      </p>
                    </div>

                    {/* Request Details Table */}
                    <div className="p-md rounded-md bg-canvas-soft border border-hairline divide-y divide-hairline text-body-sm">
                      <div className="py-2 flex items-center justify-between">
                        <span className="text-ink-muted">
                          {t('customer.waiting.requestIdLabel')}
                        </span>
                        <span className="font-mono text-caption text-ink">
                          #{requestStatus?.request_id?.slice(0, 8).toUpperCase() || '—'}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <span className="text-ink-muted">
                          {t('customer.waiting.vehicleLabel')}
                        </span>
                        <span className="font-medium text-ink">
                          {t(
                            `common.vehicles.${
                              requestStatus?.vehicle_type || selectedVehicle
                            }`
                          )}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <span className="text-ink-muted">
                          {t('customer.waiting.locationLabel')}
                        </span>
                        <span className="font-medium text-ink">
                          {requestStatus?.location_name || qrInfo.location_name}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <span className="text-ink-muted">
                          {t('customer.waiting.gpsStatusLabel')}
                        </span>
                        <span className="text-[#117a27] text-caption font-medium">
                          {t('customer.waiting.gpsVerifiedValue', {
                            distance:
                              requestStatus?.distance_meters ??
                              gpsResult?.distance_meters ??
                              0,
                          })}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <span className="text-ink-muted">
                          {t('customer.waiting.submittedAtLabel')}
                        </span>
                        <span className="text-caption text-ink">
                          {requestStatus?.requested_at
                            ? new Date(requestStatus.requested_at).toLocaleTimeString()
                            : new Date().toLocaleTimeString()}
                        </span>
                      </div>
                    </div>

                    {/* Security Notice (Section 6.1 Page 4: Customer must not receive official receipt before staff approval) */}
                    <div className="p-sm rounded-xs bg-[#fff4eb] border border-[#f8d7bd] text-caption text-accent-orange-deep">
                      {t('customer.waiting.notice')}
                    </div>
                  </>
                )}
              </Card>
            )}

            {/* ============================================================
                PAGE 5: OFFICIAL DIGITAL PARKING RECEIPT
               ============================================================ */}
            {step === 'receipt' && requestStatus?.session && (
              <CustomerReceiptCard
                data={{
                  parkingCode: requestStatus.session.parking_code,
                  businessName:
                    requestStatus.business_name || qrInfo.business_name || '',
                  locationName:
                    requestStatus.location_name || qrInfo.location_name || '',
                  locationAddress:
                    requestStatus.location_address || qrInfo.location_address,
                  vehicleType: requestStatus.vehicle_type || selectedVehicle,
                  entryTime: requestStatus.session.entry_time,
                  exitTime: requestStatus.session.exit_time,
                  status: requestStatus.session.status,
                  calculatedFee: requestStatus.session.calculated_fee,
                  currency: requestStatus.session.pricing_snapshot?.currency,
                  paymentStatus: requestStatus.session.payment_status,
                  paymentMethod: requestStatus.session.payment_method,
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

