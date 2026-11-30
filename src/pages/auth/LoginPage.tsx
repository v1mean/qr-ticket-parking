import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  ShieldCheck,
  MapPin,
  FileText,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Bike,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import type { BusinessRole } from '@/types';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signIn, signInPreviewAs, isPreviewMode } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      navigate('/dashboard');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Sign-in failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPreview = (role: BusinessRole | 'platform_admin') => {
    signInPreviewAs(role);
    navigate(role === 'platform_admin' ? '/admin' : '/dashboard');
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

      <main className="flex-1 flex items-start sm:items-center justify-center px-6 py-8 sm:p-lg pb-safe">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-lg lg:gap-xl items-center animate-fade-up">
          {/* Left Editorial Showcase (DESIGN-notion.md hero-band + multi-color sticker palette) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col space-y-lg pr-4">
            <div className="space-y-sm">
              <Badge variant="active" className="w-fit">
                <Sparkles className="h-3.5 w-3.5" />
                {t('app.freeBadge')}
              </Badge>
              <h2 className="text-heading-1 text-ink leading-[1.08]">
                {t('app.tagline')}
              </h2>
              <p className="text-body-md text-ink-muted leading-relaxed">
                {t('app.description')}
              </p>
            </div>

            {/* Polarity-Flipped Notion Hero Card with Tactile Digital Ticket Mockup */}
            <div className="bg-notion-hero rounded-xl p-lg text-white shadow-elevated border border-white/10 space-y-md relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent-green animate-pulse" />
                  <span className="text-eyebrow text-white/80 uppercase tracking-wider">
                    Digital Parking Pass
                  </span>
                </div>
                <span className="text-eyebrow px-2.5 py-0.5 rounded-full bg-white/15 text-white border border-white/15">
                  GPS Verified · 12m
                </span>
              </div>

              <div className="bg-white rounded-lg p-md text-ink shadow-soft flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                    6-Digit Parking Code
                  </p>
                  <p className="text-[32px] font-bold tracking-[0.14em] font-mono text-primary leading-none">
                    482910
                  </p>
                  <div className="flex items-center gap-2 pt-1 text-caption text-ink-muted">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full sticker-teal text-eyebrow">
                      <Bike className="h-3 w-3" />
                      {t('common.vehicles.motorcycle')}
                    </span>
                    <span className="text-ink-faint">·</span>
                    <span className="text-eyebrow text-[#117a27] font-semibold">
                      {t('common.status.active')}
                    </span>
                  </div>
                </div>
                <div className="h-16 w-16 rounded-md bg-canvas-soft border border-hairline flex items-center justify-center shrink-0">
                  <QrCode className="h-10 w-10 text-ink" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-caption text-white/85">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-accent-sky shrink-0" />
                  <span className="truncate">No Paper</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-accent-purple shrink-0" />
                  <span className="truncate">GPS Locked</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-accent-green shrink-0" />
                  <span className="truncate">KH / EN PDF</span>
                </div>
              </div>
            </div>

            {/* Multi-Color Notion Sticker Row */}
            <div className="grid grid-cols-3 gap-sm">
              <div className="bg-surface border border-hairline rounded-lg p-sm shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-md sticker-blue flex items-center justify-center shrink-0">
                  <QrCode className="h-4 w-4" />
                </div>
                <span className="text-caption font-medium text-ink-secondary leading-tight">
                  Instant QR Check-in
                </span>
              </div>
              <div className="bg-surface border border-hairline rounded-lg p-sm shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-md sticker-orange flex items-center justify-center shrink-0">
                  <MapPin className="h-4 w-4" />
                </div>
                <span className="text-caption font-medium text-ink-secondary leading-tight">
                  Entrance GPS Check
                </span>
              </div>
              <div className="bg-surface border border-hairline rounded-lg p-sm shadow-[0_1px_2px_rgba(0,0,0,0.02)] flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-md sticker-purple flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-caption font-medium text-ink-secondary leading-tight">
                  Staff Verification
                </span>
              </div>
            </div>
          </div>

          {/* Right Form Container — Open Full-Bleed on Mobile, Floating Modal Card on Tablet/Desktop */}
          <div className="lg:col-span-6 flex justify-center w-full">
            <Card
              variant="modal"
              className="w-full max-w-md border-0 shadow-none bg-transparent p-0 sm:bg-surface sm:border sm:border-hairline sm:rounded-xl sm:p-lg sm:shadow-elevated space-y-6"
            >
              <div className="space-y-2">
                <Badge variant="default" className="lg:hidden text-[11px] py-1 px-3">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t('app.freeBadge')}</span>
                </Badge>
                <h1 className="text-[22px] font-bold leading-snug sm:text-heading-2 text-ink pt-1">
                  {t('auth.loginTitle')}
                </h1>
                <p className="text-body-sm text-ink-muted leading-relaxed">
                  {t('auth.loginSubtitle')}
                </p>
              </div>

              {error && (
                <div className="p-sm rounded-md bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="email">{t('auth.emailLabel')}</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="min-h-[48px] px-3.5 rounded-md"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">{t('auth.passwordLabel')}</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    className="min-h-[48px] px-3.5 rounded-md"
                  />
                </div>

                <div className="pt-1">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full min-h-[50px]"
                    disabled={loading}
                  >
                    {loading ? t('auth.signingIn') : t('auth.signInButton')}
                    {!loading && <ArrowRight className="h-4 w-4" />}
                  </Button>
                </div>
              </form>

              {isPreviewMode && (
                <div className="pt-md border-t border-hairline space-y-xs">
                  <p className="text-eyebrow text-ink-muted">
                    {t('auth.previewQuickAccess')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="utility"
                      size="sm"
                      onClick={() => handleQuickPreview('owner')}
                    >
                      {t('auth.previewOwnerBtn')}
                    </Button>
                    <Button
                      type="button"
                      variant="utility"
                      size="sm"
                      onClick={() => handleQuickPreview('manager')}
                    >
                      {t('auth.previewManagerBtn')}
                    </Button>
                    <Button
                      type="button"
                      variant="utility"
                      size="sm"
                      onClick={() => handleQuickPreview('staff')}
                    >
                      {t('auth.previewStaffBtn')}
                    </Button>
                    <Button
                      type="button"
                      variant="utility"
                      size="sm"
                      onClick={() => handleQuickPreview('platform_admin')}
                    >
                      {t('auth.previewAdminBtn')}
                    </Button>
                  </div>
                </div>
              )}

              <div className="pt-sm border-t border-hairline text-center text-body-sm text-ink-secondary">
                {t('auth.noAccount')}{' '}
                <Link to="/register" className="text-primary font-semibold hover:underline">
                  {t('auth.registerLink')}
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
