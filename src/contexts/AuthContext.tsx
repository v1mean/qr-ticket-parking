import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import i18n from '@/i18n';
import type {
  Profile,
  Business,
  BusinessRole,
  BusinessMember,
  StaffInvitation,
  ParkingLocation,
  ParkingQrCode,
  ParkingRate,
  AuditLog,
} from '@/types';

interface AuthContextValue {
  isAuthenticated: boolean;
  isLoading: boolean;
  isPreviewMode: boolean;
  profile: Profile | null;
  business: Business | null;
  role: BusinessRole | null;
  locations: ParkingLocation[];
  activeLocation: ParkingLocation | null;
  qrCodes: ParkingQrCode[];
  activeQrCode: ParkingQrCode | null;
  rates: ParkingRate[];
  members: BusinessMember[];
  invitations: StaffInvitation[];
  auditLogs: AuditLog[];
  signIn: (email: string, password: string) => Promise<void>;
  signInPreviewAs: (role: BusinessRole | 'platform_admin') => void;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(!isSupabaseConfigured);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [role, setRole] = useState<BusinessRole | null>(null);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [qrCodes, setQrCodes] = useState<ParkingQrCode[]>([]);
  const [rates, setRates] = useState<ParkingRate[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const refreshWorkspace = useCallback(async () => {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      setProfile(state.profile);
      setBusiness(state.business);
      setRole(state.currentRole);
      setLocations([...state.locations]);
      setQrCodes([...state.qrCodes]);
      setRates([...state.rates]);
      setMembers([...state.members]);
      setInvitations([...state.invitations]);
      setAuditLogs([...state.auditLogs]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setIsAuthenticated(false);
        setProfile(null);
        setBusiness(null);
        setRole(null);
        setIsLoading(false);
        return;
      }

      setIsAuthenticated(true);

      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profileRow) {
        setProfile(profileRow as Profile);
        if (profileRow.preferred_language) {
          i18n.changeLanguage(profileRow.preferred_language);
        }
      }

      const { data: membershipRow } = await supabase
        .from('business_members')
        .select('*, businesses(*)')
        .eq('user_id', session.user.id)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle();

      if (membershipRow && membershipRow.businesses) {
        const biz = membershipRow.businesses as unknown as Business;
        setBusiness(biz);
        setRole(membershipRow.role as BusinessRole);

        const [locsRes, ratesRes, membersRes, invitesRes, logsRes] = await Promise.all([
          supabase
            .from('parking_locations')
            .select('*')
            .eq('business_id', biz.id)
            .order('created_at', { ascending: true }),
          supabase.from('parking_rates').select('*').eq('business_id', biz.id),
          supabase
            .from('business_members')
            .select('*, profile:profiles(*)')
            .eq('business_id', biz.id)
            .order('created_at', { ascending: true }),
          supabase
            .from('staff_invitations')
            .select('*')
            .eq('business_id', biz.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('audit_logs')
            .select('*')
            .eq('business_id', biz.id)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        const locList = (locsRes.data || []) as ParkingLocation[];
        setLocations(locList);
        setRates((ratesRes.data || []) as ParkingRate[]);
        setMembers((membersRes.data || []) as BusinessMember[]);
        setInvitations((invitesRes.data || []) as StaffInvitation[]);
        setAuditLogs((logsRes.data || []) as AuditLog[]);

        if (locList.length > 0) {
          const { data: qrData } = await supabase
            .from('parking_qr_codes')
            .select('*')
            .in(
              'location_id',
              locList.map((l) => l.id)
            )
            .order('created_at', { ascending: false });
          setQrCodes((qrData || []) as ParkingQrCode[]);
        } else {
          setQrCodes([]);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspace();

    if (isSupabaseConfigured) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(() => {
        refreshWorkspace();
      });
      return () => subscription.unsubscribe();
    }
  }, [refreshWorkspace]);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      setIsAuthenticated(true);
      await refreshWorkspace();
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await refreshWorkspace();
  };

  const signInPreviewAs = (targetRole: BusinessRole | 'platform_admin') => {
    const state = loadPreviewState();
    if (targetRole === 'platform_admin') {
      state.profile.system_role = 'platform_admin';
    } else {
      state.profile.system_role = 'user';
      state.currentRole = targetRole;
    }
    savePreviewState(state);
    setIsAuthenticated(true);
    refreshWorkspace();
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setIsAuthenticated(false);
  };

  const activeLocation = locations[0] || null;
  const activeQrCode =
    qrCodes.find(
      (q) => q.location_id === activeLocation?.id && q.status === 'active'
    ) || null;

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        isPreviewMode: !isSupabaseConfigured,
        profile,
        business,
        role,
        locations,
        activeLocation,
        qrCodes,
        activeQrCode,
        rates,
        members,
        invitations,
        auditLogs,
        signIn,
        signInPreviewAs,
        signOut,
        refreshWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

