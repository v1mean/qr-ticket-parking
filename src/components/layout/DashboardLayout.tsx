import { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  LayoutDashboard,
  BellRing,
  LogOut,
  History,
  BarChart3,
  Users,
  Settings,
  CheckCircle,
  Menu,
  X,
  AlertCircle,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { staffCheckinService } from '@/services/staffCheckinService';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { cn } from '@/lib/utils';
import type { BusinessRole } from '@/types';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: BusinessRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    labelKey: 'nav.dashboard',
    icon: LayoutDashboard,
    allowedRoles: ['owner', 'manager', 'staff'],
  },
  {
    to: '/dashboard/requests',
    labelKey: 'nav.requests',
    icon: BellRing,
    allowedRoles: ['owner', 'manager', 'staff'],
  },
  {
    to: '/dashboard/checkout',
    labelKey: 'nav.checkout',
    icon: CheckCircle,
    allowedRoles: ['owner', 'manager', 'staff'],
  },
  {
    to: '/dashboard/history',
    labelKey: 'nav.history',
    icon: History,
    allowedRoles: ['owner', 'manager', 'staff'],
  },
  {
    to: '/dashboard/reports',
    labelKey: 'nav.reports',
    icon: BarChart3,
    allowedRoles: ['owner', 'manager'],
  },
  {
    to: '/dashboard/staff',
    labelKey: 'nav.staff',
    icon: Users,
    allowedRoles: ['owner'],
  },
  {
    to: '/dashboard/settings',
    labelKey: 'nav.settings',
    icon: Settings,
    allowedRoles: ['owner'],
  },
];

export function DashboardLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    business,
    profile,
    role,
    locations,
    isPreviewMode,
    signInPreviewAs,
    signOut,
  } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPendingCount = useCallback(async () => {
    if (!business) return;
    try {
      const list = await staffCheckinService.getPendingRequests(business.id);
      setPendingCount(list.length);
    } catch {
      // ignore
    }
  }, [business]);

  useEffect(() => {
    refreshPendingCount();
    if (!isSupabaseConfigured) {
      const onStorage = () => refreshPendingCount();
      window.addEventListener('storage', onStorage);
      const timer = setInterval(refreshPendingCount, 2500);
      return () => {
        window.removeEventListener('storage', onStorage);
        clearInterval(timer);
      };
    }

    if (!business) return;
    const channel = supabase
      .channel(`sidebar-pending-${business.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'parking_requests',
          filter: `business_id=eq.${business.id}`,
        },
        () => refreshPendingCount()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [business, refreshPendingCount]);

  const currentRole: BusinessRole = role || 'owner';
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(currentRole)
  );

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-canvas-soft text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar — DESIGN-notion.md ex-app-shell-row */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-canvas border-r border-hairline z-30 shadow-[1px_0_12px_rgba(0,0,0,0.02)]">
        {/* Brand Header */}
        <div className="p-md border-b border-hairline flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-md bg-primary flex items-center justify-center text-white shrink-0 shadow-[0_2px_6px_rgba(0,117,222,0.28)]">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="truncate">
              <p className="text-body-sm font-bold text-ink truncate leading-tight">
                {business?.name || t('app.name')}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mt-0.5">
                {t(`common.roles.${currentRole}`)}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-sm space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/dashboard'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-md py-2.5 rounded-md text-body-sm transition-all duration-150 relative',
                    isActive
                      ? 'bg-[#ebf5fe] text-primary font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-primary'
                      : 'text-ink-secondary hover:bg-canvas-soft hover:text-ink'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{t(item.labelKey)}</span>
                {item.to === '/dashboard/requests' && pendingCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-accent-orange text-white shadow-sm animate-pulse">
                    {pendingCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Preview Role Switcher & User Footer */}
        <div className="p-md border-t border-hairline space-y-sm bg-canvas">
          {isPreviewMode && (
            <div className="p-2.5 rounded-md bg-canvas-soft border border-hairline space-y-1.5">
              <p className="text-eyebrow text-ink-muted">
                {t('nav.switchPreviewRole')}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {(['owner', 'manager', 'staff'] as BusinessRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => signInPreviewAs(r)}
                    className={cn(
                      'text-eyebrow py-1 px-1.5 rounded-xs border transition-colors capitalize',
                      currentRole === r
                        ? 'bg-primary text-white border-primary'
                        : 'bg-surface text-ink-secondary border-hairline'
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  signInPreviewAs('platform_admin');
                  navigate('/admin');
                }}
                className="w-full text-eyebrow py-1 px-2 rounded-xs border border-hairline bg-surface text-ink-secondary hover:bg-canvas transition-colors text-center"
              >
                {t('nav.platformAdmin')} →
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-body-sm font-medium text-ink truncate">
                {profile?.full_name}
              </p>
              <p className="text-caption text-ink-faint truncate">
                {business?.email}
              </p>
            </div>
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
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-canvas border-b border-hairline px-md py-sm flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-xs border border-hairline text-ink"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <span className="text-body-md font-semibold text-ink truncate max-w-[200px]">
            {business?.name || t('app.name')}
          </span>
        </div>
        <LanguageSwitcher />
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/30" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-canvas border-r border-hairline p-md flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-md">
              <div className="flex items-center justify-between pb-sm border-b border-hairline">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-md bg-primary flex items-center justify-center text-white">
                    <QrCode className="h-4 w-4" />
                  </div>
                  <span className="text-body-sm font-semibold">{business?.name}</span>
                </div>
                <button type="button" onClick={() => setMobileMenuOpen(false)}>
                  <X className="h-5 w-5 text-ink-muted" />
                </button>
              </div>
              <nav className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/dashboard'}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 px-md py-sm rounded-sm text-body-sm',
                          isActive
                            ? 'bg-canvas-soft text-primary font-medium'
                            : 'text-ink-secondary'
                        )
                      }
                    >
                      <Icon className="h-4 w-4" />
                      <span>{t(item.labelKey)}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            <div className="pt-md border-t border-hairline space-y-sm">
              {isPreviewMode && (
                <div className="grid grid-cols-3 gap-1">
                  {(['owner', 'manager', 'staff'] as BusinessRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        signInPreviewAs(r);
                        setMobileMenuOpen(false);
                      }}
                      className={cn(
                        'text-eyebrow py-1 px-1.5 rounded-xs border capitalize',
                        currentRole === r
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface text-ink-secondary border-hairline'
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
              <Button
                type="button"
                variant="utility"
                className="w-full justify-center"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                {t('nav.signOut')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Desktop Top Utility Bar */}
        <div className="hidden lg:flex items-center justify-between bg-canvas/90 backdrop-blur-md sticky top-0 z-20 border-b border-hairline px-xl py-sm">
          <div className="flex items-center gap-2">
            <Badge variant={isPreviewMode ? 'pending' : 'active'}>
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isPreviewMode ? 'bg-accent-orange' : 'bg-accent-green animate-pulse'
                )}
              />
              {isPreviewMode ? t('common.previewMode') : t('common.supabaseConnected')}
            </Badge>
            <Badge variant="purple">{t(`common.roles.${currentRole}`)}</Badge>
          </div>
          <LanguageSwitcher />
        </div>

        {/* Suspended Business Alert Banner */}
        {business?.status === 'suspended' && (
          <div className="bg-[#fdeceb] border-b border-[#f9c6c3] px-md lg:px-xl py-sm flex items-center gap-2 text-body-sm text-[#b3261e]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{t('phasePlaceholder.suspendedBusinessBanner')}</span>
          </div>
        )}

        {/* Initial Setup Prompt Banner if Owner has 0 configured locations */}
        {currentRole === 'owner' && locations.length === 0 && (
          <div className="bg-[#fff4eb] border-b border-[#f8d7bd] px-md lg:px-xl py-sm flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-body-sm text-accent-orange-deep">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{t('phasePlaceholder.setupRequiredBanner')}</span>
            </div>
            <Button
              type="button"
              variant="utility"
              size="sm"
              onClick={() => navigate('/setup')}
            >
              {t('phasePlaceholder.goToSetupBtn')}
            </Button>
          </div>
        )}

        <main className="flex-1 p-md sm:p-lg lg:p-xxl max-w-container w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

