import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ShieldAlert,
  Building2,
  CheckCircle2,
  Ban,
  MapPin,
  CarFront,
  Search,
  RefreshCw,
  LogOut,
  ArrowLeft,
  ShieldCheck,
  Users,
  FileText,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  platformAdminService,
  type PlatformStatistics,
  type PlatformBusinessSummary,
} from '@/services/platformAdminService';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import type { AuditLog, BusinessStatus } from '@/types';

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlatformAdminPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    profile,
    isPreviewMode,
    signInPreviewAs,
    signOut,
    refreshWorkspace,
  } = useAuth();

  const [stats, setStats] = useState<PlatformStatistics | null>(null);
  const [businesses, setBusinesses] = useState<PlatformBusinessSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BusinessStatus | ''>('');

  // Modal state for Suspend / Reactivate confirmation
  const [modalTarget, setModalTarget] = useState<{
    business: PlatformBusinessSummary;
    action: 'suspend' | 'reactivate';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, bizRes, logsRes] = await Promise.all([
        platformAdminService.getPlatformStatistics(),
        platformAdminService.getBusinessList({
          search,
          status: statusFilter,
        }),
        platformAdminService.getPlatformAuditLogs(),
      ]);
      setStats(statsRes);
      setBusinesses(bizRes);
      setAuditLogs(logsRes);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenGovernanceModal = (
    business: PlatformBusinessSummary,
    action: 'suspend' | 'reactivate'
  ) => {
    setModalTarget({ business, action });
    setReason('');
  };

  const handleConfirmGovernanceAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget) return;

    setSubmitting(true);
    try {
      if (modalTarget.action === 'suspend') {
        await platformAdminService.suspendBusiness(
          modalTarget.business.id,
          reason.trim() || undefined
        );
      } else {
        await platformAdminService.reactivateBusiness(
          modalTarget.business.id,
          reason.trim() || undefined
        );
      }
      setModalTarget(null);
      setReason('');
      await refreshWorkspace();
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnToWorkspace = () => {
    if (isPreviewMode) {
      signInPreviewAs('owner');
    }
    navigate('/dashboard');
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-canvas-soft text-ink flex flex-col">
      {/* Top Platform Admin Header */}
      <header className="sticky top-0 z-30 bg-canvas border-b border-hairline px-md lg:px-xl py-sm">
        <div className="max-w-container mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md bg-ink flex items-center justify-center text-white shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-body-md font-bold text-ink">
                  {t('app.name')}
                </span>
                <Badge variant="active">{t('common.roles.platform_admin')}</Badge>
                <Badge variant={isPreviewMode ? 'pending' : 'default'}>
                  {isPreviewMode
                    ? t('common.previewMode')
                    : t('common.supabaseConnected')}
                </Badge>
              </div>
              <p className="text-caption text-ink-muted hidden sm:block">
                {profile?.full_name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={handleReturnToWorkspace}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('platformAdmin.backToBusinessBtn')}
            </Button>
            <LanguageSwitcher />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              title={t('nav.signOut')}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-container w-full mx-auto p-md sm:p-lg lg:p-xxl space-y-lg animate-fade-up">
        {/* Polarity-Flipped Governance Hero Band */}
        <Card variant="featured" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-eyebrow px-2.5 py-0.5 rounded-full bg-white/15 border border-white/15 text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-sky" />
              {t('common.roles.platform_admin')}
            </span>
            <h1 className="text-heading-2 text-white">{t('platformAdmin.title')}</h1>
            <p className="text-body-sm text-white/80">
              {t('platformAdmin.subtitle')}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="bg-white text-ink border-white hover:bg-canvas-soft self-start sm:self-center"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {t('common.retry')}
          </Button>
        </Card>

        {/* Privacy Boundary Banner (Section 6.3) */}
        <Card className="p-md bg-[#ebf5fe] border-[#b8dcff] flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <p className="text-body-sm text-ink">{t('platformAdmin.privacyNotice')}</p>
        </Card>

        {/* 5 Platform KPI Cards — 2-Column Bento Grid on Mobile, 5-Column on Desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-sm sm:gap-md">
          <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] sm:text-caption font-medium text-ink-muted leading-tight">
                {t('platformAdmin.metrics.totalBusinesses')}
              </span>
              <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-blue flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
            </div>
            <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
              {stats?.total_businesses ?? 0}
            </p>
          </Card>

          <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] sm:text-caption font-medium text-ink-muted leading-tight">
                {t('platformAdmin.metrics.activeBusinesses')}
              </span>
              <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-green flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
              {stats?.active_businesses ?? 0}
            </p>
          </Card>

          <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] sm:text-caption font-medium text-ink-muted leading-tight">
                {t('platformAdmin.metrics.suspendedBusinesses')}
              </span>
              <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-orange flex items-center justify-center shrink-0">
                <Ban className="h-4 w-4" />
              </div>
            </div>
            <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
              {stats?.suspended_businesses ?? 0}
            </p>
          </Card>

          <Card variant="interactive" className="p-sm sm:p-md space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] sm:text-caption font-medium text-ink-muted leading-tight">
                {t('platformAdmin.metrics.totalLocations')}
              </span>
              <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-teal flex items-center justify-center shrink-0">
                <MapPin className="h-4 w-4" />
              </div>
            </div>
            <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
              {stats?.total_locations ?? 0}
            </p>
          </Card>

          <Card variant="interactive" className="col-span-2 lg:col-span-1 p-sm sm:p-md space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] sm:text-caption font-medium text-ink-muted leading-tight">
                {t('platformAdmin.metrics.totalSessions')}
              </span>
              <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md sticker-purple flex items-center justify-center shrink-0">
                <CarFront className="h-4 w-4" />
              </div>
            </div>
            <p className="text-heading-2 sm:text-heading-1 text-ink leading-none">
              {stats?.total_sessions ?? 0}
            </p>
          </Card>
        </div>

        {/* Registered Businesses Management Table */}
        <Card className="p-lg space-y-md">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <h2 className="text-title text-ink">
              {t('platformAdmin.businessesSectionTitle', {
                count: businesses.length,
              })}
            </h2>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:min-w-[260px]">
                <Search className="h-4 w-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('platformAdmin.searchPlaceholder')}
                  className="pl-9"
                />
              </div>

              <Select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as BusinessStatus | '')
                }
                aria-label={t('platformAdmin.statusFilterLabel')}
              >
                <option value="">
                  {t('platformAdmin.statusFilterLabel')}: {t('common.all')}
                </option>
                <option value="active">{t('common.status.active')}</option>
                <option value="suspended">{t('common.status.suspended')}</option>
              </Select>
            </div>
          </div>

          {businesses.length === 0 ? (
            <div className="py-xl text-center text-body-sm text-ink-muted">
              {t('platformAdmin.emptyBusinesses')}
            </div>
          ) : (
            <>
              {/* Mobile Business Cards (< md) */}
              <div className="md:hidden space-y-sm">
                {businesses.map((biz) => (
                  <div
                    key={biz.id}
                    className="p-md rounded-lg border border-hairline bg-canvas-soft/40 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate">{biz.name}</p>
                        <p className="text-caption text-ink-muted truncate">
                          {biz.address}
                        </p>
                      </div>
                      <Badge
                        variant={
                          biz.status === 'active' ? 'active' : 'rejected'
                        }
                      >
                        {t(`common.status.${biz.status}`)}
                      </Badge>
                    </div>

                    <div className="text-caption text-ink-secondary space-y-0.5">
                      <p className="truncate">{biz.email}</p>
                      <p className="text-ink-muted">
                        {biz.phone || '—'} • {formatDateOnly(biz.created_at)}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2 rounded-md bg-surface border border-hairline text-center text-caption">
                      <div>
                        <span className="text-ink-faint block text-[11px]">
                          {t('platformAdmin.columns.locations')}
                        </span>
                        <span className="font-semibold text-ink">
                          {biz.location_count}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-faint block text-[11px]">
                          {t('platformAdmin.columns.members')}
                        </span>
                        <span className="font-semibold text-ink">
                          {biz.member_count}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-faint block text-[11px]">
                          {t('platformAdmin.columns.sessions')}
                        </span>
                        <span className="font-semibold text-ink">
                          {biz.total_session_count}
                        </span>
                      </div>
                    </div>

                    {biz.status === 'active' ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        className="w-full min-h-[42px]"
                        onClick={() =>
                          handleOpenGovernanceModal(biz, 'suspend')
                        }
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {t('platformAdmin.suspendBtn')}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="utility"
                        size="sm"
                        className="w-full min-h-[42px]"
                        onClick={() =>
                          handleOpenGovernanceModal(biz, 'reactivate')
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-accent-green" />
                        {t('platformAdmin.reactivateBtn')}
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Business Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-hairline text-eyebrow text-ink-muted">
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.business')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.contact')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.locations')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.members')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.sessions')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.status')}
                    </th>
                    <th className="py-2.5 pr-4">
                      {t('platformAdmin.columns.registered')}
                    </th>
                    <th className="py-2.5 text-right">
                      {t('platformAdmin.columns.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-body-sm">
                  {businesses.map((biz) => (
                    <tr key={biz.id} className="hover:bg-canvas-soft/60">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-ink">{biz.name}</p>
                        <p className="text-caption text-ink-muted max-w-xs truncate">
                          {biz.address}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="text-ink-secondary">{biz.email}</p>
                        <p className="text-caption text-ink-muted">
                          {biz.phone || '—'} •{' '}
                          {biz.preferred_language === 'km' ? 'ខ្មែរ' : 'EN'}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 text-ink-secondary font-medium">
                          <MapPin className="h-3.5 w-3.5 text-ink-faint" />
                          {biz.location_count}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 text-ink-secondary font-medium">
                          <Users className="h-3.5 w-3.5 text-ink-faint" />
                          {biz.member_count}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-ink">
                          {biz.total_session_count}
                        </span>{' '}
                        <span className="text-caption text-ink-muted">
                          ({biz.active_session_count} {t('common.status.active')})
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            biz.status === 'active' ? 'active' : 'rejected'
                          }
                        >
                          {t(`common.status.${biz.status}`)}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-ink-muted text-caption">
                        {formatDateOnly(biz.created_at)}
                      </td>
                      <td className="py-3 text-right">
                        {biz.status === 'active' ? (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              handleOpenGovernanceModal(biz, 'suspend')
                            }
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {t('platformAdmin.suspendBtn')}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="utility"
                            size="sm"
                            onClick={() =>
                              handleOpenGovernanceModal(biz, 'reactivate')
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-accent-green" />
                            {t('platformAdmin.reactivateBtn')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>

        {/* Platform Governance & Registration Audit Log */}
        <Card className="p-lg space-y-md">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <div>
              <h2 className="text-title text-ink">
                {t('platformAdmin.auditSectionTitle')}
              </h2>
              <p className="text-caption text-ink-muted">
                {t('platformAdmin.auditSectionDesc')}
              </p>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-body-sm text-ink-muted py-md">
              {t('platformAdmin.noAuditLogs')}
            </p>
          ) : (
            <div className="divide-y divide-hairline">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-body-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          log.action === 'platform.business_suspended'
                            ? 'rejected'
                            : log.action === 'platform.business_reactivated'
                            ? 'active'
                            : 'default'
                        }
                      >
                        {log.action}
                      </Badge>
                      <span className="text-caption font-mono text-ink-muted">
                        {log.entity_type}
                      </span>
                    </div>
                    {log.details && (
                      <p className="text-caption text-ink-secondary">
                        {JSON.stringify(log.details)}
                      </p>
                    )}
                  </div>
                  <span className="text-caption text-ink-faint">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </main>

      {/* Suspend / Reactivate Confirmation Modal */}
      {modalTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-md"
          onClick={() => setModalTarget(null)}
        >
          <Card
            variant="modal"
            className="w-full max-w-md space-y-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                {modalTarget.action === 'suspend' ? (
                  <ShieldAlert className="h-5 w-5 text-accent-red" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-accent-green" />
                )}
                <h3 className="text-title font-bold text-ink">
                  {modalTarget.action === 'suspend'
                    ? t('platformAdmin.suspendModalTitle')
                    : t('platformAdmin.reactivateModalTitle')}
                </h3>
              </div>
              <p className="text-body-sm text-ink-secondary">
                {modalTarget.action === 'suspend'
                  ? t('platformAdmin.suspendModalDesc', {
                      name: modalTarget.business.name,
                    })
                  : t('platformAdmin.reactivateModalDesc', {
                      name: modalTarget.business.name,
                    })}
              </p>
            </div>

            <form onSubmit={handleConfirmGovernanceAction} className="space-y-md">
              <div>
                <Label htmlFor="govReason">
                  {t('platformAdmin.reasonLabel')}
                </Label>
                <Input
                  id="govReason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    modalTarget.action === 'suspend'
                      ? t('platformAdmin.suspendReasonPlaceholder')
                      : t('platformAdmin.reactivateReasonPlaceholder')
                  }
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="utility"
                  onClick={() => setModalTarget(null)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="submit"
                  variant={
                    modalTarget.action === 'suspend' ? 'danger' : 'primary'
                  }
                  disabled={submitting}
                >
                  {submitting
                    ? t('common.saving')
                    : modalTarget.action === 'suspend'
                    ? t('platformAdmin.confirmSuspendBtn')
                    : t('platformAdmin.confirmReactivateBtn')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
