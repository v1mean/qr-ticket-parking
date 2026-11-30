import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, ShieldCheck } from 'lucide-react';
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

  const [email, setEmail] = useState('owner@centralparking.kh');
  const [password, setPassword] = useState('••••••••••••');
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
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPreview = (role: BusinessRole | 'platform_admin') => {
    signInPreviewAs(role);
    navigate(role === 'platform_admin' ? '/admin' : '/dashboard');
  };

  return (
    <div className="min-h-screen bg-canvas-soft text-ink flex flex-col">
      {/* Top Bar */}
      <header className="bg-canvas border-b border-hairline px-md py-sm">
        <div className="max-w-container mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-title font-bold text-ink">{t('app.name')}</span>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-md">
        <Card variant="modal" className="w-full max-w-md space-y-lg">
          <div className="space-y-1.5">
            <Badge variant="default" className="mb-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t('app.freeBadge')}
            </Badge>
            <h1 className="text-heading-2 text-ink">{t('auth.loginTitle')}</h1>
            <p className="text-body-sm text-ink-muted">{t('auth.loginSubtitle')}</p>
          </div>

          {error && (
            <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-md">
            <div>
              <Label htmlFor="email">{t('auth.emailLabel')}</Label>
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
              <Label htmlFor="password">{t('auth.passwordLabel')}</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? t('auth.signingIn') : t('auth.signInButton')}
            </Button>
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
            <Link to="/register" className="text-primary font-medium hover:underline">
              {t('auth.registerLink')}
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}

