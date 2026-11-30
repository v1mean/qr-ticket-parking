import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import type { AuditLog, BusinessStatus, SupportedLanguage } from '@/types';

export interface PlatformStatistics {
  total_businesses: number;
  active_businesses: number;
  suspended_businesses: number;
  total_locations: number;
  total_sessions: number;
}

export interface PlatformBusinessSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string;
  preferred_language: SupportedLanguage;
  status: BusinessStatus;
  created_at: string;
  updated_at: string;
  location_count: number;
  member_count: number;
  total_session_count: number;
  active_session_count: number;
}

const PREVIEW_EXTRA_BUSINESSES_KEY = 'qr_ticket_preview_platform_businesses_v1';

function loadPreviewExtraBusinesses(): PlatformBusinessSummary[] {
  try {
    const raw = localStorage.getItem(PREVIEW_EXTRA_BUSINESSES_KEY);
    if (raw) {
      return JSON.parse(raw) as PlatformBusinessSummary[];
    }
  } catch {
    // ignore
  }

  const now = new Date();
  const defaults: PlatformBusinessSummary[] = [
    {
      id: '00000000-0000-4000-8000-000000000102',
      name: 'Riverside Night Market Parking',
      email: 'contact@riversideparking.kh',
      phone: '+855 15 999 888',
      address: 'Sisowath Quay, Daun Penh, Phnom Penh',
      preferred_language: 'km',
      status: 'active',
      created_at: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      location_count: 2,
      member_count: 5,
      total_session_count: 142,
      active_session_count: 9,
    },
    {
      id: '00000000-0000-4000-8000-000000000103',
      name: 'Siem Reap Pub Street Plaza Parking',
      email: 'admin@srparking.kh',
      phone: '+855 77 333 444',
      address: 'Street 08, Svay Dangkum, Siem Reap',
      preferred_language: 'en',
      status: 'active',
      created_at: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      location_count: 1,
      member_count: 3,
      total_session_count: 89,
      active_session_count: 4,
    },
    {
      id: '00000000-0000-4000-8000-000000000104',
      name: 'Toul Tom Poung Moto Hub',
      email: 'info@ttpmotohub.kh',
      phone: '+855 98 111 222',
      address: 'Street 155, Toul Tom Poung 1, Phnom Penh',
      preferred_language: 'km',
      status: 'suspended',
      created_at: new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      location_count: 1,
      member_count: 2,
      total_session_count: 34,
      active_session_count: 0,
    },
  ];
  localStorage.setItem(PREVIEW_EXTRA_BUSINESSES_KEY, JSON.stringify(defaults));
  return defaults;
}

function savePreviewExtraBusinesses(list: PlatformBusinessSummary[]): void {
  localStorage.setItem(PREVIEW_EXTRA_BUSINESSES_KEY, JSON.stringify(list));
}

function buildCombinedPreviewBusinesses(): PlatformBusinessSummary[] {
  const state = loadPreviewState();
  const extras = loadPreviewExtraBusinesses();
  const list: PlatformBusinessSummary[] = [];

  if (state.business) {
    const bizId = state.business.id;
    const totalSessions = state.sessions.filter((s) => s.business_id === bizId).length;
    const activeSessions = state.sessions.filter(
      (s) => s.business_id === bizId && s.status === 'active'
    ).length;

    list.push({
      id: state.business.id,
      name: state.business.name,
      email: state.business.email,
      phone: state.business.phone,
      address: state.business.address,
      preferred_language: state.business.preferred_language,
      status: state.business.status,
      created_at: state.business.created_at,
      updated_at: state.business.updated_at,
      location_count: state.locations.filter((l) => l.business_id === bizId).length,
      member_count: state.members.filter(
        (m) => m.business_id === bizId && m.status === 'active'
      ).length,
      total_session_count: totalSessions,
      active_session_count: activeSessions,
    });
  }

  for (const item of extras) {
    if (!state.business || item.id !== state.business.id) {
      list.push(item);
    }
  }

  return list;
}

export const platformAdminService = {
  async getPlatformStatistics(): Promise<PlatformStatistics> {
    if (!isSupabaseConfigured) {
      const allBusinesses = buildCombinedPreviewBusinesses();
      return {
        total_businesses: allBusinesses.length,
        active_businesses: allBusinesses.filter((b) => b.status === 'active').length,
        suspended_businesses: allBusinesses.filter((b) => b.status === 'suspended').length,
        total_locations: allBusinesses.reduce((acc, b) => acc + b.location_count, 0),
        total_sessions: allBusinesses.reduce((acc, b) => acc + b.total_session_count, 0),
      };
    }

    const { data, error } = await supabase.rpc('get_platform_statistics');
    if (error) throw error;
    return data as PlatformStatistics;
  },

  async getBusinessList(params?: {
    search?: string;
    status?: BusinessStatus | '';
  }): Promise<PlatformBusinessSummary[]> {
    const cleanSearch = params?.search?.trim().toLowerCase() || '';
    const statusFilter = params?.status || '';

    if (!isSupabaseConfigured) {
      return buildCombinedPreviewBusinesses().filter((b) => {
        if (statusFilter && b.status !== statusFilter) {
          return false;
        }
        if (cleanSearch) {
          const hay = `${b.name} ${b.email} ${b.address}`.toLowerCase();
          if (!hay.includes(cleanSearch)) return false;
        }
        return true;
      });
    }

    const { data, error } = await supabase.rpc('get_business_list', {
      p_search: cleanSearch || null,
      p_status: statusFilter || null,
    });
    if (error) throw error;
    return (data || []) as PlatformBusinessSummary[];
  },

  async suspendBusiness(businessId: string, reason?: string): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      let businessName = 'Business';

      if (state.business && state.business.id === businessId) {
        state.business.status = 'suspended';
        state.business.updated_at = now;
        businessName = state.business.name;
      } else {
        const extras = loadPreviewExtraBusinesses();
        const target = extras.find((b) => b.id === businessId);
        if (!target) throw new Error('Business not found');
        target.status = 'suspended';
        target.updated_at = now;
        businessName = target.name;
        savePreviewExtraBusinesses(extras);
      }

      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: businessId,
        user_id: state.profile.id,
        action: 'platform.business_suspended',
        entity_type: 'business',
        entity_id: businessId,
        details: {
          business_name: businessName,
          reason: reason || 'Suspended by Platform Administrator',
        },
        created_at: now,
      });

      savePreviewState(state);
      return;
    }

    const { error } = await supabase.rpc('suspend_business', {
      p_business_id: businessId,
      p_reason: reason ?? null,
    });
    if (error) throw error;
  },

  async reactivateBusiness(businessId: string, reason?: string): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      let businessName = 'Business';

      if (state.business && state.business.id === businessId) {
        state.business.status = 'active';
        state.business.updated_at = now;
        businessName = state.business.name;
      } else {
        const extras = loadPreviewExtraBusinesses();
        const target = extras.find((b) => b.id === businessId);
        if (!target) throw new Error('Business not found');
        target.status = 'active';
        target.updated_at = now;
        businessName = target.name;
        savePreviewExtraBusinesses(extras);
      }

      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: businessId,
        user_id: state.profile.id,
        action: 'platform.business_reactivated',
        entity_type: 'business',
        entity_id: businessId,
        details: {
          business_name: businessName,
          reason: reason || 'Reactivated by Platform Administrator',
        },
        created_at: now,
      });

      savePreviewState(state);
      return;
    }

    const { error } = await supabase.rpc('reactivate_business', {
      p_business_id: businessId,
      p_reason: reason ?? null,
    });
    if (error) throw error;
  },

  async getPlatformAuditLogs(): Promise<AuditLog[]> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      return state.auditLogs.filter(
        (l) =>
          l.action.startsWith('platform.') || l.action === 'business.registered'
      );
    }

    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .or('action.like.platform.%,action.eq.business.registered')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) throw error;
    return (data || []) as AuditLog[];
  },
};

