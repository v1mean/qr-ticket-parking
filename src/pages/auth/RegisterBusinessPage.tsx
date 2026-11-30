import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Sparkles } from 'lucide-react';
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

      <main className="flex-1 flex items-center justify-center p-md py-xl">
        <Card variant="modal" className="w-full max-w-xl space-y-lg">
          <div className="space-y-1.5">
            <Badge variant="active" className="mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              {t('app.freeBadge')}
            </Badge>
            <h1 className="text-heading-2 text-ink">{t('auth.registerTitle')}</h1>
            <p className="text-body-sm text-ink-muted">{t('auth.registerSubtitle')}</p>
          </div>

          {error && (
            <div className="p-sm rounded-xs bg-[#fdeceb] border border-[#f9c6c3] text-caption text-[#b3261e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-md">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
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

