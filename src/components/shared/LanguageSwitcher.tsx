import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const currentLang = i18n.language?.startsWith('km') ? 'km' : 'en';

  const toggleLanguage = () => {
    const nextLang = currentLang === 'en' ? 'km' : 'en';
    i18n.changeLanguage(nextLang);
    localStorage.setItem('qr_ticket_lang', nextLang);
  };

  return (
    <Button
      type="button"
      variant="utility"
      onClick={toggleLanguage}
      aria-label={t('common.language')}
      className="gap-1.5"
    >
      <Globe className="h-4 w-4 text-ink-muted" />
      <span>{currentLang === 'en' ? t('common.khmer') : t('common.english')}</span>
    </Button>
  );
}

