import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation, QrCode, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { businessService } from '@/services/businessService';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import type { ParkingType } from '@/types';

export function SetupWizardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { business, refreshWorkspace } = useAuth();

  const [name, setName] = useState('Main Entrance');
  const [address, setAddress] = useState(business?.address || '');
  const [latitude, setLatitude] = useState('11.5564');
  const [longitude, setLongitude] = useState('104.9282');
  const [radiusMeters, setRadiusMeters] = useState('100');
  const [parkingType, setParkingType] = useState<ParkingType>('free');
  const [detectingGps, setDetectingGps] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      return;
    }
    setDetectingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setDetectingGps(false);
      },
      (err) => {
        setError(err.message || 'Unable to retrieve your current location.');
        setDetectingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setError(null);
    setSaving(true);
    try {
      await businessService.configureLocation({
        businessId: business.id,
        name: name.trim(),
        address: address.trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        allowedRadiusMeters: Number(radiusMeters),
        parkingType,
        status: 'active',
      });
      await refreshWorkspace();
      navigate('/dashboard/settings?tab=qr');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to save location';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-notion-dots text-ink flex flex-col">
      <header className="bg-canvas/90 backdrop-blur-md border-b border-hairline px-md py-sm sticky top-0 z-20">
        <div className="max-w-container mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-md bg-primary flex items-center justify-center text-white shadow-[0_2px_6px_rgba(0,117,222,0.28)]">
              <QrCode className="h-5 w-5" />
            </div>
            <span className="text-title font-bold text-ink">
              {business?.name || t('app.name')}
            </span>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-md py-xl space-y-md">
        {/* Stepper Strip */}
        <div className="w-full max-w-xl flex items-center justify-between px-sm text-eyebrow">
          <div className="flex items-center gap-1.5 text-[#117a27]">
            <CheckCircle2 className="h-4 w-4" />
            <span>1. Account</span>
          </div>
          <div className="flex-1 h-px bg-primary/40 mx-3" />
          <div className="flex items-center gap-1.5 text-primary">
            <span className="h-5 w-5 rounded-full bg-primary text-white inline-flex items-center justify-center text-[11px]">
              2
            </span>
            <span>2. Location & GPS</span>
          </div>
          <div className="flex-1 h-px bg-hairline mx-3" />
          <div className="flex items-center gap-1.5 text-ink-faint">
            <span className="h-5 w-5 rounded-full bg-surface border border-hairline inline-flex items-center justify-center text-[11px]">
              3
            </span>
            <span>3. Entrance QR</span>
          </div>
        </div>

        <Card variant="modal" className="w-full max-w-xl space-y-lg animate-fade-up">
          <div className="space-y-1.5">
            <Badge variant="pending">
              <MapPin className="h-3.5 w-3.5" />
              {t('onboarding.stepBadge')}
            </Badge>
            <h1 className="text-heading-2 text-ink">{t('onboarding.title')}</h1>
            <p className="text-body-sm text-ink-muted">{t('onboarding.subtitle')}</p>
          </div>

          {error && (
            <div className="p-sm rounded-md bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-md">
            <div>
              <Label htmlFor="locName">{t('onboarding.locationNameLabel')} *</Label>
              <Input
                id="locName"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('onboarding.locationNamePlaceholder')}
              />
            </div>

            <div>
              <Label htmlFor="locAddress">{t('onboarding.locationAddressLabel')} *</Label>
              <Input
                id="locAddress"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div className="p-md rounded-lg bg-canvas-soft border border-hairline space-y-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-md sticker-blue flex items-center justify-center">
                    <MapPin className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-caption font-semibold text-ink">
                    GPS Coordinates
                  </span>
                </div>
                <Button
                  type="button"
                  variant="utility"
                  size="sm"
                  onClick={handleUseCurrentGps}
                  disabled={detectingGps}
                >
                  <Navigation className="h-3.5 w-3.5 text-primary" />
                  {detectingGps ? t('onboarding.detectingGps') : t('onboarding.useCurrentGpsBtn')}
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

            <Button type="submit" variant="primary" className="w-full" disabled={saving}>
              {saving ? t('common.saving') : t('onboarding.completeSetupBtn')}
              {!saving && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
