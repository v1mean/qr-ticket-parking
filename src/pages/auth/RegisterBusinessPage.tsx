import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Sparkles, ArrowRight, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { businessService } from '@/services/businessService';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import type { SupportedLanguage } from '@/types';

export function RegisterBusinessPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { refreshWorkspace } = useAuth();

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    i18n.language?.startsWith('km') ? 'km' : 'en'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await businessService.registerBusiness({
        businessName: businessName.trim(),
        ownerName: ownerName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        address: address.trim(),
        preferredLanguage,
      });
      i18n.changeLanguage(preferredLanguage);
      await refreshWorkspace();
      navigate('/setup');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to register business';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas sm:bg-notion-dots text-ink flex flex-col">
      {/* Top Bar */}
      <header className="bg-canvas/95 backdrop-blur-md border-b border-hairline px-5 sm:px-md py-3 pt-safe sticky top-0 z-20">
        <div className="max-w-container mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md bg-primary flex items-center justify-center text-white shrink-0 shadow-[0_2px_6px_rgba(0,117,222,0.28)]">
              <QrCode className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-body-md sm:text-title font-bold text-ink tracking-tight block leading-tight truncate">
                {t('app.name')}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-ink-muted truncate">
                {t('app.tagline')}
              </span>
            </div>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center px-6 py-8 sm:p-lg sm:py-xl pb-safe">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-lg lg:gap-xl items-start animate-fade-up">
          {/* Left Onboarding Benefits Column */}
          <div className="hidden lg:flex lg:col-span-5 flex-col space-y-md pt-sm">
            <Badge variant="active" className="w-fit">
              <Sparkles className="h-3.5 w-3.5" />
              {t('app.freeBadge')}
            </Badge>
            <h2 className="text-heading-2 text-ink">
              {t('auth.registerTitle')}
            </h2>
            <p className="text-body-sm text-ink-muted leading-relaxed">
              {t('auth.registerSubtitle')}
            </p>

            <div className="space-y-sm pt-2">
              <div className="bg-surface border border-hairline rounded-lg p-md shadow-soft flex items-start gap-3">
                <div className="h-9 w-9 rounded-md sticker-blue flex items-center justify-center shrink-0">
                  <QrCode className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-body-sm font-semibold text-ink">
                    1. Create Business Account
                  </p>
                  <p className="text-caption text-ink-muted">
                    Instant workspace for your parking lot & staff team.
                  </p>
                </div>
              </div>

              <div className="bg-surface border border-hairline rounded-lg p-md shadow-soft flex items-start gap-3">
                <div className="h-9 w-9 rounded-md sticker-orange flex items-center justify-center shrink-0">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-body-sm font-semibold text-ink">
                    2. Set Entrance GPS & Print QR
                  </p>
                  <p className="text-caption text-ink-muted">
                    Bind each QR code to your real-life parking gate coordinates.
                  </p>
                </div>
              </div>

              <div className="bg-surface border border-hairline rounded-lg p-md shadow-soft flex items-start gap-3">
                <div className="h-9 w-9 rounded-md sticker-green flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-body-sm font-semibold text-ink">
                    3. Go Paperless Immediately
                  </p>
                  <p className="text-caption text-ink-muted">
                    Approve arrivals live, issue 6-digit codes, and track daily revenue.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-notion-hero text-white rounded-xl p-md shadow-soft flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-accent-sky shrink-0" />
              <p className="text-caption text-white/90">
                100% Free forever · English & ខ្មែរ · Works on any phone browser
              </p>
            </div>
          </div>

          {/* Right Registration Form — Open Full-Bleed on Mobile, Floating Modal Card on Tablet/Desktop */}
          <Card
            variant="modal"
            className="lg:col-span-7 w-full border-0 shadow-none bg-transparent p-0 sm:bg-surface sm:border sm:border-hairline sm:rounded-xl sm:p-lg sm:shadow-elevated space-y-6"
          >
            <div className="space-y-2">
              <Badge variant="active" className="lg:hidden text-[11px] py-1 px-3">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t('app.freeBadge')}</span>
              </Badge>
              <h1 className="text-[22px] font-bold leading-snug sm:text-heading-2 text-ink pt-1">
                {t('auth.registerTitle')}
              </h1>
              <p className="text-body-sm text-ink-muted leading-relaxed">
                {t('auth.registerSubtitle')}
              </p>
            </div>

            {error && (
              <div className="p-sm rounded-md bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-md">
                <div>
                  <Label htmlFor="businessName">{t('auth.businessNameLabel')} *</Label>
                  <Input
                    id="businessName"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={t('auth.businessNamePlaceholder')}
                  />
                </div>

                <div>
                  <Label htmlFor="ownerName">{t('auth.ownerNameLabel')} *</Label>
                  <Input
                    id="ownerName"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder={t('auth.ownerNamePlaceholder')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="email">{t('auth.emailLabel')} *</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                  />
                </div>

                <div>
                  <Label htmlFor="password">{t('auth.passwordLabel')} *</Label>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div>
                  <Label htmlFor="phone">{t('auth.phoneLabel')}</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t('auth.phonePlaceholder')}
                  />
                </div>

                <div>
                  <Label htmlFor="preferredLanguage">{t('auth.preferredLanguageLabel')}</Label>
                  <Select
                    id="preferredLanguage"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                  >
                    <option value="en">{t('common.english')}</option>
                    <option value="km">{t('common.khmer')}</option>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="address">{t('auth.addressLabel')} *</Label>
                <Input
                  id="address"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t('auth.addressPlaceholder')}
                />
              </div>

              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? t('auth.creatingAccount') : t('auth.createAccountBtn')}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            <div className="pt-sm border-t border-hairline text-center text-body-sm text-ink-secondary">
              {t('auth.haveAccount')}{' '}
              <Link to="/login" className="text-primary font-semibold hover:underline">
                {t('auth.loginLink')}
              </Link>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
