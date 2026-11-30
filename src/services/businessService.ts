import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type {
  Business,
  Profile,
  BusinessMember,
  BusinessRole,
  StaffInvitation,
  ParkingLocation,
  ParkingQrCode,
  ParkingRate,
  ParkingRequest,
  ParkingSession,
  Payment,
  AuditLog,
  SupportedLanguage,
  ParkingType,
  LocationStatus,
  PricingType,
  RoundingMethod,
  CurrencyCode,
} from '@/types';

const PREVIEW_STORAGE_KEY = 'qr_ticket_preview_state_v1';

export interface PreviewState {
  profile: Profile;
  business: Business | null;
  currentRole: BusinessRole;
  members: BusinessMember[];
  invitations: StaffInvitation[];
  locations: ParkingLocation[];
  qrCodes: ParkingQrCode[];
  rates: ParkingRate[];
  requests: ParkingRequest[];
  sessions: ParkingSession[];
  payments: Payment[];
  lookupAttempts: { attempted_code: string; was_successful: boolean; attempted_at: string }[];
  auditLogs: AuditLog[];
}

function generateSecureHexToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getDefaultPreviewState(): PreviewState {
  const now = new Date().toISOString();
  const ownerId = '00000000-0000-4000-8000-000000000001';
  const businessId = '00000000-0000-4000-8000-000000000101';
  const locationId = '00000000-0000-4000-8000-000000000201';

  const ownerProfile: Profile = {
    id: ownerId,
    full_name: 'Sokha Chan',
    phone: '+855 12 345 678',
    preferred_language: 'en',
    system_role: 'user',
    created_at: now,
    updated_at: now,
  };

  return {
    profile: ownerProfile,
    business: {
      id: businessId,
      name: 'Phnom Penh Central Parking',
      logo_url: null,
      email: 'owner@centralparking.kh',
      phone: '+855 12 345 678',
      address: 'Street 51, Boeung Keng Kang 1, Phnom Penh',
      preferred_language: 'en',
      status: 'active',
      created_at: now,
      updated_at: now,
    },
    currentRole: 'owner',
    members: [
      {
        id: '00000000-0000-4000-8000-000000000301',
        business_id: businessId,
        user_id: ownerId,
        role: 'owner',
        status: 'active',
        created_at: now,
        profile: ownerProfile,
      },
      {
        id: '00000000-0000-4000-8000-000000000302',
        business_id: businessId,
        user_id: '00000000-0000-4000-8000-000000000002',
        role: 'manager',
        status: 'active',
        created_at: now,
        profile: {
          id: '00000000-0000-4000-8000-000000000002',
          full_name: 'Dara Sok',
          phone: '+855 17 888 999',
          preferred_language: 'km',
          system_role: 'user',
          created_at: now,
          updated_at: now,
        },
      },
      {
        id: '00000000-0000-4000-8000-000000000303',
        business_id: businessId,
        user_id: '00000000-0000-4000-8000-000000000003',
        role: 'staff',
        status: 'active',
        created_at: now,
        profile: {
          id: '00000000-0000-4000-8000-000000000003',
          full_name: 'Vanna Keo',
          phone: '+855 96 222 333',
          preferred_language: 'km',
          system_role: 'user',
          created_at: now,
          updated_at: now,
        },
      },
    ],
    invitations: [],
    locations: [
      {
        id: locationId,
        business_id: businessId,
        name: 'Main Entrance — Street 51',
        address: 'Street 51, Boeung Keng Kang 1, Phnom Penh',
        latitude: 11.5564,
        longitude: 104.9282,
        allowed_radius_meters: 100,
        parking_type: 'paid',
        timezone: 'Asia/Phnom_Penh',
        status: 'active',
        created_at: now,
        updated_at: now,
      },
    ],
    qrCodes: [
      {
        id: '00000000-0000-4000-8000-000000000401',
        location_id: locationId,
        qr_token: 'ppcp_9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a',
        status: 'active',
        created_at: now,
        revoked_at: null,
      },
    ],
    rates: [
      {
        id: '00000000-0000-4000-8000-000000000501',
        business_id: businessId,
        location_id: locationId,
        vehicle_type: 'motorcycle',
        pricing_type: 'fixed',
        base_price: 0.25,
        additional_hour_price: null,
        maximum_daily_price: 1.0,
        rounding_method: 'ceil_hour',
        currency: 'USD',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: '00000000-0000-4000-8000-000000000502',
        business_id: businessId,
        location_id: locationId,
        vehicle_type: 'car',
        pricing_type: 'hourly',
        base_price: 0.5,
        additional_hour_price: 0.5,
        maximum_daily_price: 5.0,
        rounding_method: 'ceil_hour',
        currency: 'USD',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    requests: [],
    sessions: [],
    payments: [],
    lookupAttempts: [],
    auditLogs: [
      {
        id: '00000000-0000-4000-8000-000000000601',
        business_id: businessId,
        user_id: ownerId,
        action: 'business.registered',
        entity_type: 'business',
        entity_id: businessId,
        details: { name: 'Phnom Penh Central Parking' },
        created_at: now,
      },
    ],
  };
}

export function loadPreviewState(): PreviewState {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) {
      const initial = getDefaultPreviewState();
      localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as PreviewState;
    if (!parsed.requests) parsed.requests = [];
    if (!parsed.sessions) parsed.sessions = [];
    if (!parsed.payments) parsed.payments = [];
    if (!parsed.lookupAttempts) parsed.lookupAttempts = [];
    return parsed;
  } catch {
    return getDefaultPreviewState();
  }
}

export function savePreviewState(state: PreviewState): void {
  localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(state));
}

export interface RegisterBusinessInput {
  businessName: string;
  ownerName: string;
  email: string;
  password?: string;
  phone: string;
  address: string;
  preferredLanguage: SupportedLanguage;
}

export interface ConfigureLocationInput {
  businessId: string;
  locationId?: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  allowedRadiusMeters: number;
  parkingType: ParkingType;
  status: LocationStatus;
}

export interface UpdateRateInput {
  id?: string;
  businessId: string;
  locationId: string;
  vehicleType: 'motorcycle' | 'car';
  pricingType: PricingType;
  basePrice: number;
  additionalHourPrice: number | null;
  maximumDailyPrice: number | null;
  roundingMethod: RoundingMethod;
  currency: CurrencyCode;
}

export const businessService = {
  async registerBusiness(input: RegisterBusinessInput): Promise<{ businessId: string }> {
    if (!isSupabaseConfigured) {
      const now = new Date().toISOString();
      const businessId = crypto.randomUUID();
      const ownerId = crypto.randomUUID();
      const profile: Profile = {
        id: ownerId,
        full_name: input.ownerName,
        phone: input.phone || null,
        preferred_language: input.preferredLanguage,
        system_role: 'user',
        created_at: now,
        updated_at: now,
      };
      const newState: PreviewState = {
        profile,
        business: {
          id: businessId,
          name: input.businessName,
          logo_url: null,
          email: input.email,
          phone: input.phone || null,
          address: input.address,
          preferred_language: input.preferredLanguage,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
        currentRole: 'owner',
        members: [
          {
            id: crypto.randomUUID(),
            business_id: businessId,
            user_id: ownerId,
            role: 'owner',
            status: 'active',
            created_at: now,
            profile,
          },
        ],
        invitations: [],
        locations: [],
        qrCodes: [],
        rates: [],
        requests: [],
        sessions: [],
        payments: [],
        lookupAttempts: [],
        auditLogs: [
          {
            id: crypto.randomUUID(),
            business_id: businessId,
            user_id: ownerId,
            action: 'business.registered',
            entity_type: 'business',
            entity_id: businessId,
            details: { name: input.businessName, email: input.email },
            created_at: now,
          },
        ],
      };
      savePreviewState(newState);
      return { businessId };
    }

    // Live Supabase registration
    if (input.password) {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            full_name: input.ownerName,
            phone: input.phone,
            preferred_language: input.preferredLanguage,
          },
        },
      });
      if (signUpError) throw signUpError;
      if (!signUpData.session) {
        throw new Error(
          'Email confirmation is enabled in Supabase. Please check your inbox to confirm your email, or turn off "Confirm email" in Supabase Dashboard → Authentication → Providers → Email and try again.'
        );
      }
    }

    const { data, error } = await supabase.rpc('register_business_with_owner', {
      p_business_name: input.businessName,
      p_owner_name: input.ownerName,
      p_email: input.email,
      p_phone: input.phone,
      p_address: input.address,
      p_preferred_language: input.preferredLanguage,
    });
    if (error) throw error;
    return { businessId: data as string };
  },

  async updateBusinessProfile(
    businessId: string,
    updates: Partial<Pick<Business, 'name' | 'email' | 'phone' | 'address' | 'preferred_language'>>
  ): Promise<Business> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      if (!state.business) throw new Error('No active business');
      state.business = {
        ...state.business,
        ...updates,
        updated_at: new Date().toISOString(),
      };
      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: businessId,
        user_id: state.profile.id,
        action: 'business.updated',
        entity_type: 'business',
        entity_id: businessId,
        details: updates,
        created_at: new Date().toISOString(),
      });
      savePreviewState(state);
      return state.business;
    }

    const { data, error } = await supabase
      .from('businesses')
      .update(updates)
      .eq('id', businessId)
      .select('*')
      .single();
    if (error) throw error;
    return data as Business;
  },

  async configureLocation(input: ConfigureLocationInput): Promise<ParkingLocation> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      let loc = state.locations.find((l) => l.id === input.locationId);

      if (!loc) {
        const newLocId = crypto.randomUUID();
        loc = {
          id: newLocId,
          business_id: input.businessId,
          name: input.name,
          address: input.address,
          latitude: input.latitude,
          longitude: input.longitude,
          allowed_radius_meters: input.allowedRadiusMeters,
          parking_type: input.parkingType,
          timezone: 'Asia/Phnom_Penh',
          status: input.status,
          created_at: now,
          updated_at: now,
        };
        state.locations.push(loc);

        // Create default rates for motorcycle and car
        state.rates.push(
          {
            id: crypto.randomUUID(),
            business_id: input.businessId,
            location_id: newLocId,
            vehicle_type: 'motorcycle',
            pricing_type: input.parkingType === 'free' ? 'free' : 'fixed',
            base_price: input.parkingType === 'free' ? 0 : 0.25,
            additional_hour_price: null,
            maximum_daily_price: null,
            rounding_method: 'ceil_hour',
            currency: 'USD',
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          {
            id: crypto.randomUUID(),
            business_id: input.businessId,
            location_id: newLocId,
            vehicle_type: 'car',
            pricing_type: input.parkingType === 'free' ? 'free' : 'hourly',
            base_price: input.parkingType === 'free' ? 0 : 0.5,
            additional_hour_price: input.parkingType === 'free' ? null : 0.5,
            maximum_daily_price: null,
            rounding_method: 'ceil_hour',
            currency: 'USD',
            is_active: true,
            created_at: now,
            updated_at: now,
          }
        );

        // Generate initial QR code
        state.qrCodes.unshift({
          id: crypto.randomUUID(),
          location_id: newLocId,
          qr_token: generateSecureHexToken(24),
          status: 'active',
          created_at: now,
          revoked_at: null,
        });

        state.auditLogs.unshift({
          id: crypto.randomUUID(),
          business_id: input.businessId,
          user_id: state.profile.id,
          action: 'location.created',
          entity_type: 'parking_location',
          entity_id: newLocId,
          details: { name: input.name, radius_meters: input.allowedRadiusMeters },
          created_at: now,
        });
      } else {
        loc.name = input.name;
        loc.address = input.address;
        loc.latitude = input.latitude;
        loc.longitude = input.longitude;
        loc.allowed_radius_meters = input.allowedRadiusMeters;
        loc.parking_type = input.parkingType;
        loc.status = input.status;
        loc.updated_at = now;

        state.auditLogs.unshift({
          id: crypto.randomUUID(),
          business_id: input.businessId,
          user_id: state.profile.id,
          action: 'location.updated',
          entity_type: 'parking_location',
          entity_id: loc.id,
          details: {
            name: input.name,
            radius_meters: input.allowedRadiusMeters,
            parking_type: input.parkingType,
            status: input.status,
          },
          created_at: now,
        });
      }

      savePreviewState(state);
      return loc;
    }

    const { data: locId, error } = await supabase.rpc('configure_parking_location', {
      p_business_id: input.businessId,
      p_location_id: input.locationId ?? null,
      p_name: input.name,
      p_address: input.address,
      p_latitude: input.latitude,
      p_longitude: input.longitude,
      p_allowed_radius_meters: input.allowedRadiusMeters,
      p_parking_type: input.parkingType,
      p_timezone: 'Asia/Phnom_Penh',
      p_status: input.status,
    });
    if (error) throw error;

    const { data: locationRow, error: fetchErr } = await supabase
      .from('parking_locations')
      .select('*')
      .eq('id', locId)
      .single();
    if (fetchErr) throw fetchErr;
    return locationRow as ParkingLocation;
  },

  async regenerateQrCode(locationId: string): Promise<ParkingQrCode> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      state.qrCodes.forEach((qr) => {
        if (qr.location_id === locationId && qr.status === 'active') {
          qr.status = 'revoked';
          qr.revoked_at = now;
        }
      });
      const newQr: ParkingQrCode = {
        id: crypto.randomUUID(),
        location_id: locationId,
        qr_token: generateSecureHexToken(24),
        status: 'active',
        created_at: now,
        revoked_at: null,
      };
      state.qrCodes.unshift(newQr);
      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: state.business?.id ?? null,
        user_id: state.profile.id,
        action: 'qr_code.regenerated',
        entity_type: 'parking_qr_code',
        entity_id: newQr.id,
        details: { location_id: locationId },
        created_at: now,
      });
      savePreviewState(state);
      return newQr;
    }

    const { data, error } = await supabase.rpc('regenerate_parking_qr', {
      p_location_id: locationId,
    });
    if (error) throw error;
    return data as ParkingQrCode;
  },

  async revokeQrCode(qrCodeId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      const target = state.qrCodes.find((q) => q.id === qrCodeId);
      if (target) {
        target.status = 'revoked';
        target.revoked_at = now;
        state.auditLogs.unshift({
          id: crypto.randomUUID(),
          business_id: state.business?.id ?? null,
          user_id: state.profile.id,
          action: 'qr_code.revoked',
          entity_type: 'parking_qr_code',
          entity_id: qrCodeId,
          details: { revoked_at: now },
          created_at: now,
        });
        savePreviewState(state);
      }
      return;
    }

    const { error } = await supabase.rpc('revoke_parking_qr', {
      p_qr_code_id: qrCodeId,
    });
    if (error) throw error;
  },

  async saveParkingRate(input: UpdateRateInput): Promise<ParkingRate> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date().toISOString();
      let existing = state.rates.find(
        (r) => r.location_id === input.locationId && r.vehicle_type === input.vehicleType
      );
      if (existing) {
        existing.pricing_type = input.pricingType;
        existing.base_price = input.basePrice;
        existing.additional_hour_price = input.additionalHourPrice;
        existing.maximum_daily_price = input.maximumDailyPrice;
        existing.rounding_method = input.roundingMethod;
        existing.currency = input.currency;
        existing.updated_at = now;
      } else {
        existing = {
          id: crypto.randomUUID(),
          business_id: input.businessId,
          location_id: input.locationId,
          vehicle_type: input.vehicleType,
          pricing_type: input.pricingType,
          base_price: input.basePrice,
          additional_hour_price: input.additionalHourPrice,
          maximum_daily_price: input.maximumDailyPrice,
          rounding_method: input.roundingMethod,
          currency: input.currency,
          is_active: true,
          created_at: now,
          updated_at: now,
        };
        state.rates.push(existing);
      }

      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: input.businessId,
        user_id: state.profile.id,
        action: 'pricing.updated',
        entity_type: 'parking_rate',
        entity_id: existing.id,
        details: {
          vehicle_type: input.vehicleType,
          pricing_type: input.pricingType,
          base_price: input.basePrice,
          currency: input.currency,
        },
        created_at: now,
      });

      savePreviewState(state);
      return existing;
    }

    const { data, error } = await supabase
      .from('parking_rates')
      .upsert(
        {
          business_id: input.businessId,
          location_id: input.locationId,
          vehicle_type: input.vehicleType,
          pricing_type: input.pricingType,
          base_price: input.basePrice,
          additional_hour_price: input.additionalHourPrice,
          maximum_daily_price: input.maximumDailyPrice,
          rounding_method: input.roundingMethod,
          currency: input.currency,
          is_active: true,
        },
        { onConflict: 'location_id,vehicle_type' }
      )
      .select('*')
      .single();

    if (error) throw error;
    return data as ParkingRate;
  },

  async createStaffInvitation(input: {
    businessId: string;
    fullName: string;
    email: string;
    role: 'manager' | 'staff';
  }): Promise<StaffInvitation> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const now = new Date();
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const invite: StaffInvitation = {
        id: crypto.randomUUID(),
        business_id: input.businessId,
        email: input.email,
        full_name: input.fullName,
        role: input.role,
        invite_token: generateSecureHexToken(20),
        status: 'pending',
        invited_by: state.profile.id,
        expires_at: expires.toISOString(),
        created_at: now.toISOString(),
      };
      state.invitations.unshift(invite);
      state.auditLogs.unshift({
        id: crypto.randomUUID(),
        business_id: input.businessId,
        user_id: state.profile.id,
        action: 'staff.invited',
        entity_type: 'staff_invitation',
        entity_id: invite.id,
        details: { email: input.email, full_name: input.fullName, role: input.role },
        created_at: now.toISOString(),
      });
      savePreviewState(state);
      return invite;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('staff_invitations')
      .insert({
        business_id: input.businessId,
        full_name: input.fullName,
        email: input.email,
        role: input.role,
        invited_by: user.id,
      })
      .select('*')
      .single();
    if (error) throw error;
    return data as StaffInvitation;
  },

  async updateStaffMember(
    memberId: string,
    updates: { role?: BusinessRole; status?: 'active' | 'deactivated' }
  ): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const member = state.members.find((m) => m.id === memberId);
      if (member && member.role !== 'owner') {
        if (updates.role) member.role = updates.role;
        if (updates.status) member.status = updates.status;
        state.auditLogs.unshift({
          id: crypto.randomUUID(),
          business_id: member.business_id,
          user_id: state.profile.id,
          action: 'staff.updated',
          entity_type: 'business_member',
          entity_id: member.id,
          details: { name: member.profile?.full_name, ...updates },
          created_at: new Date().toISOString(),
        });
        savePreviewState(state);
      }
      return;
    }

    const { error } = await supabase
      .from('business_members')
      .update(updates)
      .eq('id', memberId);
    if (error) throw error;
  },

  async revokeInvitation(invitationId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const inv = state.invitations.find((i) => i.id === invitationId);
      if (inv) {
        inv.status = 'revoked';
        savePreviewState(state);
      }
      return;
    }

    const { error } = await supabase
      .from('staff_invitations')
      .update({ status: 'revoked' })
      .eq('id', invitationId);
    if (error) throw error;
  },
};

