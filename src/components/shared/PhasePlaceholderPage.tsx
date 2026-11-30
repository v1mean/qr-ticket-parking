import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Clock, Settings, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

interface PhasePlaceholderPageProps {
  titleKey: string;
  phaseLabel: string;
}

export function PhasePlaceholderPage({
  titleKey,
  phaseLabel,
}: PhasePlaceholderPageProps) {
  const { t } = useTranslation();
  const { role } = useAuth();

  return (
    <div className="space-y-lg">
      <h1 className="text-heading-2 text-ink">{t(titleKey)}</h1>

      {/* DESIGN-notion.md: ex-empty-state-card */}
      <Card variant="soft" className="text-center max-w-xl mx-auto space-y-md py-xxl">
        <div className="mx-auto h-10 w-10 rounded-full bg-surface border border-hairline flex items-center justify-center text-primary">
          <Clock className="h-5 w-5" />
        </div>
        <Badge variant="default">
          {t('phasePlaceholder.comingInPhase', { phase: phaseLabel })}
        </Badge>
        <p className="text-body-md text-ink-secondary">
          {t('phasePlaceholder.description')}
        </p>

        {role === 'owner' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-sm">
            <Link to="/dashboard/settings">
              <Button variant="primary">
                <Settings className="h-4 w-4" />
                {t('nav.settings')}
              </Button>
            </Link>
            <Link to="/dashboard/staff">
              <Button variant="secondary">
                <Users className="h-4 w-4" />
                {t('nav.staff')}
              </Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}

