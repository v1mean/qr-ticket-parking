import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, UserCheck } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';

export function AcceptInvitePage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signInPreviewAs, refreshWorkspace } = useAuth();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (!isSupabaseConfigured) {
        signInPreviewAs('staff');
        navigate('/dashboard');
        return;
      }

      const { error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (signUpErr) throw signUpErr;

      const { error: rpcErr } = await supabase.rpc('accept_staff_invitation', {
        p_invite_token: token.trim(),
      });
      if (rpcErr) throw rpcErr;

      await refreshWorkspace();
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept invitation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas-soft text-ink flex flex-col">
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
            <Badge variant="default">
              <UserCheck className="h-3.5 w-3.5" />
              Staff Onboarding
            </Badge>
            <h1 className="text-heading-2 text-ink">{t('auth.inviteTitle')}</h1>
            <p className="text-body-sm text-ink-muted">{t('auth.inviteSubtitle')}</p>
          </div>

          {error && (
            <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-md">
            <div>
              <Label htmlFor="inviteToken">{t('auth.inviteTokenLabel')} *</Label>
              <Input
                id="inviteToken"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="font-mono"
              />
            </div>

            <div>
              <Label htmlFor="fullName">{t('staffPage.staffNameLabel')} *</Label>
              <Input
                id="fullName"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="email">{t('auth.emailLabel')} *</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? t('common.loading') : t('auth.acceptInviteBtn')}
            </Button>
          </form>

          <div className="pt-sm border-t border-hairline text-center text-body-sm text-ink-secondary">
            {t('auth.haveAccount')}{' '}
            <Link to="/login" className="text-primary font-medium hover:underline">
              {t('auth.loginLink')}
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}

