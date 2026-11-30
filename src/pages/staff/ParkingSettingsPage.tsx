import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QRCodeCanvas } from 'qrcode.react';
import {
  MapPin,
  QrCode,
  DollarSign,
  Building2,
  Navigation,
  Copy,
  Check,
  Download,
  Printer,
  RefreshCw,
  Ban,
  Bike,
  Car,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { businessService } from '@/services/businessService';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type {
  ParkingType,
  LocationStatus,
  PricingType,
  RoundingMethod,
  CurrencyCode,
  SupportedLanguage,
} from '@/types';

type SettingsTab = 'location' | 'qr' | 'pricing' | 'business';

export function ParkingSettingsPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    business,
    locations,
    activeLocation: defaultLocation,
    qrCodes,
    rates,
    refreshWorkspace,
  } = useAuth();

  const initialTab = (searchParams.get('tab') as SettingsTab) || 'location';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [isCreatingNewLocation, setIsCreatingNewLocation] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedLocationId && defaultLocation) {
      setSelectedLocationId(defaultLocation.id);
    }
  }, [defaultLocation, selectedLocationId]);

  const activeLocation = isCreatingNewLocation
    ? null
    : locations.find((l) => l.id === selectedLocationId) || defaultLocation;

  const activeQrCode =
    qrCodes.find(
      (q) => q.location_id === activeLocation?.id && q.status === 'active'
    ) || null;

  const locationQrHistory = qrCodes.filter(
    (q) => q.location_id === activeLocation?.id
  );

  // Location Form State
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [latitude, setLatitude] = useState('11.5564');
  const [longitude, setLongitude] = useState('104.9282');
  const [radiusMeters, setRadiusMeters] = useState('100');
  const [parkingType, setParkingType] = useState<ParkingType>('paid');
  const [locStatus, setLocStatus] = useState<LocationStatus>('active');
  const [detectingGps, setDetectingGps] = useState(false);

  // Business Profile Form State
  const [bizName, setBizName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizLang, setBizLang] = useState<SupportedLanguage>('en');

  // Pricing Form State (Motorcycle & Car)
  const [motoPricingType, setMotoPricingType] = useState<PricingType>('fixed');
  const [motoBasePrice, setMotoBasePrice] = useState('0.25');
  const [motoAddHour, setMotoAddHour] = useState('');
  const [motoMaxDaily, setMotoMaxDaily] = useState('1.00');
  const [motoRounding, setMotoRounding] = useState<RoundingMethod>('ceil_hour');
  const [motoCurrency, setMotoCurrency] = useState<CurrencyCode>('USD');

  const [carPricingType, setCarPricingType] = useState<PricingType>('hourly');
  const [carBasePrice, setCarBasePrice] = useState('0.50');
  const [carAddHour, setCarAddHour] = useState('0.50');
  const [carMaxDaily, setCarMaxDaily] = useState('5.00');
  const [carRounding, setCarRounding] = useState<RoundingMethod>('ceil_hour');
  const [carCurrency, setCarCurrency] = useState<CurrencyCode>('USD');

  useEffect(() => {
    if (activeLocation) {
      setLocName(activeLocation.name);
      setLocAddress(activeLocation.address);
      setLatitude(String(activeLocation.latitude));
      setLongitude(String(activeLocation.longitude));
      setRadiusMeters(String(activeLocation.allowed_radius_meters));
      setParkingType(activeLocation.parking_type);
      setLocStatus(activeLocation.status);
    }
  }, [activeLocation]);

  useEffect(() => {
    if (business) {
      setBizName(business.name);
      setBizEmail(business.email);
      setBizPhone(business.phone || '');
      setBizAddress(business.address);
      setBizLang(business.preferred_language);
    }
  }, [business]);

  useEffect(() => {
    if (!activeLocation) return;
    const motoRate = rates.find(
      (r) =>
        r.location_id === activeLocation.id && r.vehicle_type === 'motorcycle'
    );
    if (motoRate) {
      setMotoPricingType(motoRate.pricing_type);
      setMotoBasePrice(String(motoRate.base_price));
      setMotoAddHour(
        motoRate.additional_hour_price !== null ? String(motoRate.additional_hour_price) : ''
      );
      setMotoMaxDaily(
        motoRate.maximum_daily_price !== null ? String(motoRate.maximum_daily_price) : ''
      );
      setMotoRounding(motoRate.rounding_method);
      setMotoCurrency(motoRate.currency);
    }
    const carRate = rates.find(
      (r) => r.location_id === activeLocation.id && r.vehicle_type === 'car'
    );
    if (carRate) {
      setCarPricingType(carRate.pricing_type);
      setCarBasePrice(String(carRate.base_price));
      setCarAddHour(
        carRate.additional_hour_price !== null ? String(carRate.additional_hour_price) : ''
      );
      setCarMaxDaily(
        carRate.maximum_daily_price !== null ? String(carRate.maximum_daily_price) : ''
      );
      setCarRounding(carRate.rounding_method);
      setCarCurrency(carRate.currency);
    }
  }, [rates, activeLocation]);

  const showSavedMessage = () => {
    setFeedback(t('common.saved'));
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleTabChange = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) return;
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setDetectingGps(false);
      },
      () => setDetectingGps(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleStartNewLocation = () => {
    setIsCreatingNewLocation(true);
    setLocName('');
    setLocAddress(business?.address || '');
    setLatitude('11.5564');
    setLongitude('104.9282');
    setRadiusMeters('100');
    setParkingType('paid');
    setLocStatus('active');
    handleTabChange('location');
  };

  const handleCancelNewLocation = () => {
    setIsCreatingNewLocation(false);
    if (defaultLocation) {
      setSelectedLocationId(defaultLocation.id);
    }
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    const savedLoc = await businessService.configureLocation({
      businessId: business.id,
      locationId: isCreatingNewLocation ? undefined : activeLocation?.id,
      name: locName.trim(),
      address: locAddress.trim(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      allowedRadiusMeters: Number(radiusMeters),
      parkingType,
      status: locStatus,
    });
    setIsCreatingNewLocation(false);
    setSelectedLocationId(savedLoc.id);
    await refreshWorkspace();
    showSavedMessage();
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    await businessService.updateBusinessProfile(business.id, {
      name: bizName.trim(),
      email: bizEmail.trim(),
      phone: bizPhone.trim() || null,
      address: bizAddress.trim(),
      preferred_language: bizLang,
    });
    i18n.changeLanguage(bizLang);
    await refreshWorkspace();
    showSavedMessage();
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !activeLocation) return;
    await Promise.all([
      businessService.saveParkingRate({
        businessId: business.id,
        locationId: activeLocation.id,
        vehicleType: 'motorcycle',
        pricingType: motoPricingType,
        basePrice: motoPricingType === 'free' ? 0 : Number(motoBasePrice || 0),
        additionalHourPrice: motoAddHour ? Number(motoAddHour) : null,
        maximumDailyPrice: motoMaxDaily ? Number(motoMaxDaily) : null,
        roundingMethod: motoRounding,
        currency: motoCurrency,
      }),
      businessService.saveParkingRate({
        businessId: business.id,
        locationId: activeLocation.id,
        vehicleType: 'car',
        pricingType: carPricingType,
        basePrice: carPricingType === 'free' ? 0 : Number(carBasePrice || 0),
        additionalHourPrice: carAddHour ? Number(carAddHour) : null,
        maximumDailyPrice: carMaxDaily ? Number(carMaxDaily) : null,
        roundingMethod: carRounding,
        currency: carCurrency,
      }),
    ]);
    await refreshWorkspace();
    showSavedMessage();
  };

  const handleRegenerateQr = async () => {
    if (!activeLocation) return;
    await businessService.regenerateQrCode(activeLocation.id);
    await refreshWorkspace();
    showSavedMessage();
  };

  const handleRevokeQr = async (qrId: string) => {
    await businessService.revokeQrCode(qrId);
    await refreshWorkspace();
    showSavedMessage();
  };

  const checkinUrl = activeQrCode
    ? `${window.location.origin}/checkin/${activeQrCode.qr_token}`
    : '';

  const handleCopyUrl = () => {
    if (!checkinUrl) return;
    navigator.clipboard.writeText(checkinUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleDownloadQr = () => {
    const canvas = qrWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `qr-${activeLocation?.name || 'parking'}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handlePrintQr = () => {
    window.print();
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'location', label: t('settings.tabs.location'), icon: MapPin },
    { id: 'qr', label: t('settings.tabs.qr'), icon: QrCode },
    { id: 'pricing', label: t('settings.tabs.pricing'), icon: DollarSign },
    { id: 'business', label: t('settings.tabs.business'), icon: Building2 },
  ];

  return (
    <div className="space-y-xl">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-heading-2 text-ink">{t('settings.title')}</h1>
        <p className="text-body-sm text-ink-muted">{t('settings.subtitle')}</p>
      </div>

      {/* Location Selector Bar (Each Location Has Its Own Real-Life Coordinates & QR Code) */}
      {activeTab !== 'business' && (
        <Card className="p-md bg-surface flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="flex items-center gap-2 text-body-sm font-medium text-ink">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <span>{t('settings.selectLocationLabel')}:</span>
            </div>
            {isCreatingNewLocation ? (
              <Badge variant="pending">
                {t('settings.creatingNewLocationBadge')}
              </Badge>
            ) : (
              <Select
                value={activeLocation?.id || ''}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="max-w-xs"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.address})
                  </option>
                ))}
              </Select>
            )}
          </div>
          <div>
            {isCreatingNewLocation ? (
              <Button
                type="button"
                variant="utility"
                size="sm"
                onClick={handleCancelNewLocation}
              >
                {t('settings.cancelNewLocationBtn')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="utility"
                size="sm"
                onClick={handleStartNewLocation}
              >
                {t('settings.addNewLocationBtn')}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Tab Navigation Bar — Horizontally Scrollable Pill Bar on Mobile */}
      <div className="flex w-full overflow-x-auto no-scrollbar sm:inline-flex sm:w-auto gap-1.5 p-1 rounded-lg bg-surface border border-hairline shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 px-md py-2.5 sm:py-2 rounded-md text-caption sm:text-body-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150',
                isActive
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-ink-secondary hover:bg-canvas-soft hover:text-ink'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="p-sm rounded-xs bg-[#eaf8ed] border border-[#c3ebd0] text-caption text-[#117a27]">
          {feedback}
        </div>
      )}

      {/* TAB 1: LOCATION & GPS */}
      {activeTab === 'location' && (
        <Card variant="elevated">
          <CardHeader>
            <CardTitle>{t('settings.locationSectionTitle')}</CardTitle>
            <CardDescription>{t('settings.locationSectionDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveLocation} className="space-y-md max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="locName">{t('onboarding.locationNameLabel')} *</Label>
                  <Input
                    id="locName"
                    required
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="locStatus">{t('settings.locationStatusLabel')}</Label>
                  <Select
                    id="locStatus"
                    value={locStatus}
                    onChange={(e) => setLocStatus(e.target.value as LocationStatus)}
                  >
                    <option value="active">{t('common.status.active')}</option>
                    <option value="inactive">{t('common.status.inactive')}</option>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="locAddress">{t('onboarding.locationAddressLabel')} *</Label>
                <Input
                  id="locAddress"
                  required
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                />
              </div>

              <div className="p-md rounded-md bg-canvas-soft border border-hairline space-y-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-caption font-semibold text-ink">
                    GPS Coordinates (Haversine Anchor)
                  </span>
                  <Button
                    type="button"
                    variant="utility"
                    size="sm"
                    onClick={handleUseCurrentGps}
                    disabled={detectingGps}
                  >
                    <Navigation className="h-3.5 w-3.5 text-primary" />
                    {detectingGps
                      ? t('onboarding.detectingGps')
                      : t('onboarding.useCurrentGpsBtn')}
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  <div>
                    <Label htmlFor="lat">{t('onboarding.latitudeLabel')} *</Label>
                    <Input
                      id="lat"
                      type="number"
                      step="any"
                      required
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="lng">{t('onboarding.longitudeLabel')} *</Label>
                    <Input
                      id="lng"
                      type="number"
                      step="any"
                      required
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="radius">{t('onboarding.gpsRadiusLabel')} *</Label>
                  <Input
                    id="radius"
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(e.target.value)}
                  />
                  <p className="text-caption text-ink-faint mt-1">
                    {t('onboarding.gpsRadiusHint')}
                  </p>
                </div>

                <div>
                  <Label htmlFor="parkingType">{t('onboarding.parkingTypeLabel')}</Label>
                  <Select
                    id="parkingType"
                    value={parkingType}
                    onChange={(e) => setParkingType(e.target.value as ParkingType)}
                  >
                    <option value="free">{t('onboarding.freeParkingOption')}</option>
                    <option value="paid">{t('onboarding.paidParkingOption')}</option>
                  </Select>
                </div>
              </div>

              <Button type="submit" variant="primary">
                {t('common.save')}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: QR CODE MANAGEMENT */}
      {activeTab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
          <Card variant="elevated" className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t('settings.qrSectionTitle')}</CardTitle>
              <CardDescription>{t('settings.qrSectionDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-lg">
              {activeQrCode ? (
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-lg">
                  <div
                    ref={qrWrapperRef}
                    className="p-md bg-surface rounded-lg border border-hairline shadow-soft shrink-0"
                  >
                    <QRCodeCanvas
                      value={checkinUrl}
                      size={200}
                      level="H"
                      includeMargin
                    />
                  </div>

                  <div className="flex-1 space-y-md w-full">
                    <div className="p-sm rounded-md bg-canvas-soft border border-hairline space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-eyebrow text-ink-muted">
                          {t('settings.qrBoundLocationTitle')}
                        </span>
                        <Badge variant="active">{t('common.status.active')}</Badge>
                      </div>
                      <p className="text-body-sm font-semibold text-ink flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-primary shrink-0" />
                        {activeLocation?.name}
                      </p>
                      <p className="text-caption text-ink-secondary">
                        {activeLocation?.address}
                      </p>
                      <p className="text-caption font-mono text-ink-muted">
                        {t('settings.qrBoundCoordinates', {
                          lat: activeLocation?.latitude,
                          lon: activeLocation?.longitude,
                          radius: activeLocation?.allowed_radius_meters,
                        })}
                      </p>
                    </div>

                    <div>
                      <Label>{t('settings.checkinUrlLabel')}</Label>
                      <div className="flex items-center gap-2">
                        <Input readOnly value={checkinUrl} className="font-mono text-caption" />
                        <Button
                          type="button"
                          variant="utility"
                          onClick={handleCopyUrl}
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="h-4 w-4 text-accent-green" />
                              {t('common.copied')}
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              {t('common.copy')}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <Link to={`/checkin/${activeQrCode.qr_token}`}>
                        <Button type="button" variant="primary">
                          <ExternalLink className="h-4 w-4" />
                          {t('settings.openCheckinPreviewBtn')}
                        </Button>
                      </Link>
                      <Button type="button" variant="secondary" onClick={handleDownloadQr}>
                        <Download className="h-4 w-4" />
                        {t('common.download')} PNG
                      </Button>
                      <Button type="button" variant="utility" onClick={handlePrintQr}>
                        <Printer className="h-4 w-4" />
                        {t('common.print')}
                      </Button>
                      <Button type="button" variant="utility" onClick={handleRegenerateQr}>
                        <RefreshCw className="h-4 w-4" />
                        {t('settings.regenerateQrBtn')}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => handleRevokeQr(activeQrCode.id)}
                      >
                        <Ban className="h-4 w-4" />
                        {t('settings.revokeQrBtn')}
                      </Button>
                    </div>

                    <p className="text-caption text-ink-faint">
                      {t('settings.revokeWarning')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-lg rounded-lg bg-canvas-soft border border-hairline text-center space-y-md">
                  <p className="text-body-md text-ink-secondary">
                    {t('settings.noActiveQr')}
                  </p>
                  <Button type="button" variant="primary" onClick={handleRegenerateQr}>
                    <QrCode className="h-4 w-4" />
                    {t('settings.generateNewQrBtn')}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* QR Token History */}
          <Card variant="default">
            <CardHeader>
              <CardTitle>{t('settings.qrHistoryTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-hairline text-caption">
                {locationQrHistory.map((qr) => (
                  <li key={qr.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <Badge variant={qr.status === 'active' ? 'active' : 'completed'}>
                        {t(`common.status.${qr.status}`)}
                      </Badge>
                      <span className="text-ink-faint">
                        {new Date(qr.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="font-mono text-ink-muted truncate">{qr.qr_token}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: PRICING RULES */}
      {activeTab === 'pricing' && (
        <form onSubmit={handleSavePricing} className="space-y-lg">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
            {/* Motorcycle Pricing Card */}
            <Card variant="elevated">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bike className="h-5 w-5 text-accent-teal" />
                  {t('common.vehicles.motorcycle')}
                </CardTitle>
                <CardDescription>{t('settings.pricingSectionDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  <div>
                    <Label>{t('settings.pricingTypeLabel')}</Label>
                    <Select
                      value={motoPricingType}
                      onChange={(e) => setMotoPricingType(e.target.value as PricingType)}
                    >
                      <option value="free">{t('settings.pricingTypes.free')}</option>
                      <option value="fixed">{t('settings.pricingTypes.fixed')}</option>
                      <option value="hourly">{t('settings.pricingTypes.hourly')}</option>
                      <option value="daily">{t('settings.pricingTypes.daily')}</option>
                    </Select>
                  </div>
                  <div>
                    <Label>{t('settings.currencyLabel')}</Label>
                    <Select
                      value={motoCurrency}
                      onChange={(e) => setMotoCurrency(e.target.value as CurrencyCode)}
                    >
                      <option value="USD">USD ($)</option>
                      <option value="KHR">KHR (៛)</option>
                    </Select>
                  </div>
                </div>

                {motoPricingType !== 'free' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                      <div>
                        <Label>{t('settings.basePriceLabel')}</Label>
                        <Input
                          type="number"
                          step="any"
                          min={0}
                          value={motoBasePrice}
                          onChange={(e) => setMotoBasePrice(e.target.value)}
                        />
                      </div>
                      {motoPricingType === 'hourly' && (
                        <div>
                          <Label>{t('settings.additionalHourPriceLabel')}</Label>
                          <Input
                            type="number"
                            step="any"
                            min={0}
                            value={motoAddHour}
                            onChange={(e) => setMotoAddHour(e.target.value)}
                          />
                        </div>
                      )}
                      <div>
                        <Label>{t('settings.maxDailyPriceLabel')}</Label>
                        <Input
                          type="number"
                          step="any"
                          min={0}
                          value={motoMaxDaily}
                          onChange={(e) => setMotoMaxDaily(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <Label>{t('settings.roundingMethodLabel')}</Label>
                      <Select
                        value={motoRounding}
                        onChange={(e) => setMotoRounding(e.target.value as RoundingMethod)}
                      >
                        <option value="ceil_hour">
                          {t('settings.roundingMethods.ceil_hour')}
                        </option>
                        <option value="ceil_30min">
                          {t('settings.roundingMethods.ceil_30min')}
                        </option>
                        <option value="ceil_15min">
                          {t('settings.roundingMethods.ceil_15min')}
                        </option>
                        <option value="exact_minute">
                          {t('settings.roundingMethods.exact_minute')}
                        </option>
                      </Select>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Car Pricing Card */}
            <Card variant="elevated">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Car className="h-5 w-5 text-primary" />
                  {t('common.vehicles.car')}
                </CardTitle>
                <CardDescription>{t('settings.pricingSectionDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  <div>
                    <Label>{t('settings.pricingTypeLabel')}</Label>
                    <Select
                      value={carPricingType}
                      onChange={(e) => setCarPricingType(e.target.value as PricingType)}
                    >
                      <option value="free">{t('settings.pricingTypes.free')}</option>
                      <option value="fixed">{t('settings.pricingTypes.fixed')}</option>
                      <option value="hourly">{t('settings.pricingTypes.hourly')}</option>
                      <option value="daily">{t('settings.pricingTypes.daily')}</option>
                    </Select>
                  </div>
                  <div>
                    <Label>{t('settings.currencyLabel')}</Label>
                    <Select
                      value={carCurrency}
                      onChange={(e) => setCarCurrency(e.target.value as CurrencyCode)}
                    >
                      <option value="USD">USD ($)</option>
                      <option value="KHR">KHR (៛)</option>
                    </Select>
                  </div>
                </div>

                {carPricingType !== 'free' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                      <div>
                        <Label>{t('settings.basePriceLabel')}</Label>
                        <Input
                          type="number"
                          step="any"
                          min={0}
                          value={carBasePrice}
                          onChange={(e) => setCarBasePrice(e.target.value)}
                        />
                      </div>
                      {carPricingType === 'hourly' && (
                        <div>
                          <Label>{t('settings.additionalHourPriceLabel')}</Label>
                          <Input
                            type="number"
                            step="any"
                            min={0}
                            value={carAddHour}
                            onChange={(e) => setCarAddHour(e.target.value)}
                          />
                        </div>
                      )}
                      <div>
                        <Label>{t('settings.maxDailyPriceLabel')}</Label>
                        <Input
                          type="number"
                          step="any"
                          min={0}
                          value={carMaxDaily}
                          onChange={(e) => setCarMaxDaily(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <Label>{t('settings.roundingMethodLabel')}</Label>
                      <Select
                        value={carRounding}
                        onChange={(e) => setCarRounding(e.target.value as RoundingMethod)}
                      >
                        <option value="ceil_hour">
                          {t('settings.roundingMethods.ceil_hour')}
                        </option>
                        <option value="ceil_30min">
                          {t('settings.roundingMethods.ceil_30min')}
                        </option>
                        <option value="ceil_15min">
                          {t('settings.roundingMethods.ceil_15min')}
                        </option>
                        <option value="exact_minute">
                          {t('settings.roundingMethods.exact_minute')}
                        </option>
                      </Select>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <Button type="submit" variant="primary">
            {t('common.save')}
          </Button>
        </form>
      )}

      {/* TAB 4: BUSINESS PROFILE */}
      {activeTab === 'business' && (
        <Card variant="elevated">
          <CardHeader>
            <CardTitle>{t('settings.businessSectionTitle')}</CardTitle>
            <CardDescription>{t('settings.businessSectionDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveBusiness} className="space-y-md max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="bizName">{t('auth.businessNameLabel')} *</Label>
                  <Input
                    id="bizName"
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="bizEmail">{t('auth.emailLabel')} *</Label>
                  <Input
                    id="bizEmail"
                    type="email"
                    required
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="bizPhone">{t('auth.phoneLabel')}</Label>
                  <Input
                    id="bizPhone"
                    value={bizPhone}
                    onChange={(e) => setBizPhone(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="bizLang">{t('auth.preferredLanguageLabel')}</Label>
                  <Select
                    id="bizLang"
                    value={bizLang}
                    onChange={(e) => setBizLang(e.target.value as SupportedLanguage)}
                  >
                    <option value="en">{t('common.english')}</option>
                    <option value="km">{t('common.khmer')}</option>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="bizAddress">{t('auth.addressLabel')} *</Label>
                <Input
                  id="bizAddress"
                  required
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                />
              </div>

              <Button type="submit" variant="primary">
                {t('common.save')}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

