import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus, Copy, Check, ShieldAlert, History } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { businessService } from '@/services/businessService';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import type { BusinessRole } from '@/types';

export function StaffManagementPage() {
  const { t } = useTranslation();
  const { business, members, invitations, auditLogs, refreshWorkspace } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'staff'>('staff');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await businessService.createStaffInvitation({
        businessId: business.id,
        fullName: fullName.trim(),
        email: email.trim(),
        role: inviteRole,
      });
      setFullName('');
      setEmail('');
      await refreshWorkspace();
      setFeedback(t('common.saved'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: BusinessRole) => {
    await businessService.updateStaffMember(memberId, { role: newRole });
    await refreshWorkspace();
  };

  const handleToggleStatus = async (
    memberId: string,
    currentStatus: 'active' | 'deactivated'
  ) => {
    const nextStatus = currentStatus === 'active' ? 'deactivated' : 'active';
    await businessService.updateStaffMember(memberId, { status: nextStatus });
    await refreshWorkspace();
  };

  const handleRevokeInvite = async (inviteId: string) => {
    await businessService.revokeInvitation(inviteId);
    await refreshWorkspace();
  };

  const copyInviteLink = (id: string, token: string) => {
    const url = `${window.location.origin}/accept-invite?token=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-xl">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-heading-2 text-ink">{t('staffPage.title')}</h1>
        <p className="text-body-sm text-ink-muted">{t('staffPage.subtitle')}</p>
      </div>

      {/* Role Permissions Guide + Invite Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        <Card variant="elevated" className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              {t('staffPage.inviteCardTitle')}
            </CardTitle>
            <CardDescription>{t('staffPage.inviteCardDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            {feedback && (
              <div className="mb-md p-sm rounded-xs bg-[#eaf8ed] border border-[#c3ebd0] text-caption text-[#117a27]">
                {feedback}
              </div>
            )}
            <form onSubmit={handleInvite} className="space-y-md">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                <div>
                  <Label htmlFor="staffName">{t('staffPage.staffNameLabel')} *</Label>
                  <Input
                    id="staffName"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('staffPage.staffNamePlaceholder')}
                  />
                </div>
                <div>
                  <Label htmlFor="staffEmail">{t('staffPage.staffEmailLabel')} *</Label>
                  <Input
                    id="staffEmail"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('staffPage.staffEmailPlaceholder')}
                  />
                </div>
                <div>
                  <Label htmlFor="staffRole">{t('staffPage.staffRoleLabel')}</Label>
                  <Select
                    id="staffRole"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'manager' | 'staff')}
                  >
                    <option value="staff">{t('common.roles.staff')}</option>
                    <option value="manager">{t('common.roles.manager')}</option>
                  </Select>
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? t('common.saving') : t('staffPage.sendInviteBtn')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Role Matrix Reference Card */}
        <Card variant="default">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-ink-secondary" />
              RBAC Roles
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-sm text-caption">
            <div className="p-2.5 rounded-xs bg-canvas-soft border border-hairline">
              <p className="font-semibold text-ink">{t('common.roles.owner')}</p>
              <p className="text-ink-muted mt-0.5">{t('staffPage.roleDescriptions.owner')}</p>
            </div>
            <div className="p-2.5 rounded-xs bg-canvas-soft border border-hairline">
              <p className="font-semibold text-ink">{t('common.roles.manager')}</p>
              <p className="text-ink-muted mt-0.5">{t('staffPage.roleDescriptions.manager')}</p>
            </div>
            <div className="p-2.5 rounded-xs bg-canvas-soft border border-hairline">
              <p className="font-semibold text-ink">{t('common.roles.staff')}</p>
              <p className="text-ink-muted mt-0.5">{t('staffPage.roleDescriptions.staff')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Team Members Table — DESIGN-notion.md ex-data-table-cell */}
      <Card variant="default" className="p-0 overflow-hidden">
        <div className="p-lg border-b border-hairline">
          <h2 className="text-heading-3 text-ink">{t('staffPage.membersTableTitle')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                <th className="py-sm px-md">{t('staffPage.columns.name')}</th>
                <th className="py-sm px-md">{t('staffPage.columns.role')}</th>
                <th className="py-sm px-md">{t('staffPage.columns.status')}</th>
                <th className="py-sm px-md text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-body-sm">
              {members.map((member) => (
                <tr key={member.id} className="bg-surface">
                  <td className="py-sm px-md">
                    <p className="font-medium text-ink">
                      {member.profile?.full_name || 'Staff Member'}
                    </p>
                    <p className="text-caption text-ink-faint">
                      {member.profile?.phone || '—'}
                    </p>
                  </td>
                  <td className="py-sm px-md">
                    {member.role === 'owner' ? (
                      <Badge variant="default">{t('common.roles.owner')}</Badge>
                    ) : (
                      <Select
                        value={member.role}
                        onChange={(e) =>
                          handleRoleChange(member.id, e.target.value as BusinessRole)
                        }
                        className="w-36 min-h-[34px] py-1"
                      >
                        <option value="manager">{t('common.roles.manager')}</option>
                        <option value="staff">{t('common.roles.staff')}</option>
                      </Select>
                    )}
                  </td>
                  <td className="py-sm px-md">
                    <Badge
                      variant={member.status === 'active' ? 'active' : 'completed'}
                    >
                      {t(`common.status.${member.status}`)}
                    </Badge>
                  </td>
                  <td className="py-sm px-md text-right">
                    {member.role !== 'owner' && (
                      <Button
                        type="button"
                        variant="utility"
                        size="sm"
                        onClick={() => handleToggleStatus(member.id, member.status)}
                      >
                        {member.status === 'active'
                          ? t('staffPage.deactivateBtn')
                          : t('staffPage.activateBtn')}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pending Invitations Table */}
      {invitations.length > 0 && (
        <Card variant="default" className="p-0 overflow-hidden">
          <div className="p-lg border-b border-hairline">
            <h2 className="text-heading-3 text-ink">
              {t('staffPage.invitationsTableTitle')}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas-soft border-b border-hairline text-eyebrow uppercase text-ink-muted">
                  <th className="py-sm px-md">{t('staffPage.columns.name')}</th>
                  <th className="py-sm px-md">{t('staffPage.columns.role')}</th>
                  <th className="py-sm px-md">{t('staffPage.columns.status')}</th>
                  <th className="py-sm px-md text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-body-sm">
                {invitations.map((inv) => (
                  <tr key={inv.id} className="bg-surface">
                    <td className="py-sm px-md">
                      <p className="font-medium text-ink">{inv.full_name}</p>
                      <p className="text-caption text-ink-faint">{inv.email}</p>
                    </td>
                    <td className="py-sm px-md">
                      <Badge variant="default">{t(`common.roles.${inv.role}`)}</Badge>
                    </td>
                    <td className="py-sm px-md">
                      <Badge
                        variant={inv.status === 'pending' ? 'pending' : 'completed'}
                      >
                        {t(`common.status.${inv.status}`)}
                      </Badge>
                    </td>
                    <td className="py-sm px-md text-right space-x-2">
                      {inv.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            variant="utility"
                            size="sm"
                            onClick={() => copyInviteLink(inv.id, inv.invite_token)}
                          >
                            {copiedId === inv.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-accent-green" />
                                {t('common.copied')}
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                {t('staffPage.columns.inviteLink')}
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRevokeInvite(inv.id)}
                          >
                            {t('staffPage.revokeInviteBtn')}
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Recent Audit Logs */}
      <Card variant="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-ink-muted" />
            {t('staffPage.activityTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-hairline text-body-sm">
            {auditLogs.slice(0, 6).map((log) => (
              <li
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="completed">{log.action}</Badge>
                  <span className="text-ink-secondary font-mono text-caption">
                    {JSON.stringify(log.details)}
                  </span>
                </div>
                <span className="text-caption text-ink-faint">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

