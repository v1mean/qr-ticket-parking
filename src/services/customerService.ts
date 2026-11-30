import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { loadPreviewState, savePreviewState } from '@/services/businessService';
import type {
  VehicleType,
  SupportedLanguage,
  ParkingType,
  PricingType,
  CurrencyCode,
  RequestStatus,
  ParkingRequest,
} from '@/types';

export interface PublicRateSummary {
  vehicle_type: VehicleType;
  pricing_type: PricingType;
  base_price: number;
  additional_hour_price: number | null;
  maximum_daily_price: number | null;
  currency: CurrencyCode;
}

export interface ValidatedQrResponse {
  valid: boolean;
  error_code?: 'INVALID_QR' | 'REVOKED_QR' | 'INACTIVE_LOCATION' | 'INACTIVE_BUSINESS';
  message?: string;
  business_name?: string;
  business_logo_url?: string | null;
  preferred_language?: SupportedLanguage;
  location_name?: string;
  location_address?: string;
  allowed_radius_meters?: number;
  parking_type?: ParkingType;
  timezone?: string;
  rates?: PublicRateSummary[];
  /** Exposed only in Local Preview Mode so the desktop GPS simulator knows the anchor coordinates */
  preview_anchor_lat?: number;
  preview_anchor_lng?: number;
}

export interface GpsVerificationResponse {
  verified: boolean;
  error_code?:
    | 'INVALID_COORDINATES'
    | 'POOR_ACCURACY'
    | 'INVALID_QR'
    | 'INACTIVE_LOCATION'
    | 'INACTIVE_BUSINESS'
    | 'OUTSIDE_RADIUS';
  distance_meters?: number;
  allowed_radius_meters?: number;
  accuracy_meters?: number;
  message?: string;
}

export interface CreatedRequestResponse {
  request_id: string;
  receipt_token: string;
  status: RequestStatus;
  vehicle_type: VehicleType;
  requested_at: string;
  distance_meters: number;
  business_name: string;
  location_name: string;
}

export interface CustomerRequestStatusResponse {
  found: boolean;
  request_id?: string;
  receipt_token?: string;
  request_status?: RequestStatus;
  rejection_reason?: string | null;
  vehicle_type?: VehicleType;
  requested_at?: string;
  distance_meters?: number;
  business_name?: string;
  location_name?: string;
  location_address?: string;
  timezone?: string;
  session?: {
    session_id: string;
    parking_code: string;
    status: string;
    entry_time: string;
    exit_time: string | null;
    calculated_fee: number | null;
    payment_status: string;
    pricing_snapshot?: {
      pricing_type: string;
      base_price: number;
      currency: string;
    };
    payment_method?: string | null;
  } | null;
}

/**
 * Authoritative Haversine distance formula in meters (Section 9.2)
 */
export function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export const customerService = {
  async validateParkingQr(qrToken: string): Promise<ValidatedQrResponse> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const qr = state.qrCodes.find((q) => q.qr_token === qrToken);

      if (!qr) {
        return {
          valid: false,
          error_code: 'INVALID_QR',
          message: 'This QR code is not recognized.',
        };
      }

      if (qr.status !== 'active') {
        return {
          valid: false,
          error_code: 'REVOKED_QR',
          message: 'This QR code has been revoked.',
        };
      }

      const loc = state.locations.find((l) => l.id === qr.location_id);
      if (!loc || loc.status !== 'active') {
        return {
          valid: false,
          error_code: 'INACTIVE_LOCATION',
          message: 'This parking entrance is currently inactive.',
        };
      }

      if (!state.business || state.business.status !== 'active') {
        return {
          valid: false,
          error_code: 'INACTIVE_BUSINESS',
          message: 'This parking business is currently unavailable.',
        };
      }

      const locRates: PublicRateSummary[] = state.rates
        .filter((r) => r.location_id === loc.id && r.is_active)
        .map((r) => ({
          vehicle_type: r.vehicle_type,
          pricing_type: r.pricing_type,
          base_price: r.base_price,
          additional_hour_price: r.additional_hour_price,
          maximum_daily_price: r.maximum_daily_price,
          currency: r.currency,
        }));

      return {
        valid: true,
        business_name: state.business.name,
        business_logo_url: state.business.logo_url,
        preferred_language: state.business.preferred_language,
        location_name: loc.name,
        location_address: loc.address,
        allowed_radius_meters: loc.allowed_radius_meters,
        parking_type: loc.parking_type,
        timezone: loc.timezone,
        rates: locRates,
        preview_anchor_lat: loc.latitude,
        preview_anchor_lng: loc.longitude,
      };
    }

    const { data, error } = await supabase.rpc('validate_parking_qr', {
      p_qr_token: qrToken,
    });
    if (error) throw error;
    return data as ValidatedQrResponse;
  },

  async verifyCustomerLocation(params: {
    qrToken: string;
    customerLat: number;
    customerLng: number;
    accuracyMeters: number;
  }): Promise<GpsVerificationResponse> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const qr = state.qrCodes.find(
        (q) => q.qr_token === params.qrToken && q.status === 'active'
      );
      if (!qr) {
        return { verified: false, error_code: 'INVALID_QR' };
      }
      const loc = state.locations.find(
        (l) => l.id === qr.location_id && l.status === 'active'
      );
      if (!loc) {
        return { verified: false, error_code: 'INACTIVE_LOCATION' };
      }

      if (
        params.accuracyMeters < 0 ||
        params.accuracyMeters > 300 ||
        Number.isNaN(params.accuracyMeters)
      ) {
        return {
          verified: false,
          error_code: 'POOR_ACCURACY',
          accuracy_meters: Math.round(params.accuracyMeters),
          allowed_radius_meters: loc.allowed_radius_meters,
        };
      }

      const distance = calculateHaversineMeters(
        loc.latitude,
        loc.longitude,
        params.customerLat,
        params.customerLng
      );

      if (distance > loc.allowed_radius_meters) {
        return {
          verified: false,
          error_code: 'OUTSIDE_RADIUS',
          distance_meters: distance,
          allowed_radius_meters: loc.allowed_radius_meters,
          accuracy_meters: Math.round(params.accuracyMeters),
        };
      }

      return {
        verified: true,
        distance_meters: distance,
        allowed_radius_meters: loc.allowed_radius_meters,
        accuracy_meters: Math.round(params.accuracyMeters),
      };
    }

    const { data, error } = await supabase.rpc('verify_customer_location', {
      p_qr_token: params.qrToken,
      p_customer_lat: params.customerLat,
      p_customer_lng: params.customerLng,
      p_accuracy_meters: params.accuracyMeters,
    });
    if (error) throw error;
    return data as GpsVerificationResponse;
  },

  async createParkingRequest(params: {
    qrToken: string;
    vehicleType: VehicleType;
    customerLat: number;
    customerLng: number;
    accuracyMeters: number;
    existingReceiptToken?: string | null;
  }): Promise<CreatedRequestResponse> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const qr = state.qrCodes.find(
        (q) => q.qr_token === params.qrToken && q.status === 'active'
      );
      if (!qr) throw new Error('QR code is invalid or revoked');

      const loc = state.locations.find(
        (l) => l.id === qr.location_id && l.status === 'active'
      );
      if (!loc || !state.business || state.business.status !== 'active') {
        throw new Error('Parking location is unavailable');
      }

      // Prevent duplicate pending requests from repeated clicks/refreshes
      if (params.existingReceiptToken) {
        const existing = state.requests.find(
          (r) =>
            r.receipt_token === params.existingReceiptToken &&
            r.location_id === loc.id &&
            r.status === 'pending'
        );
        if (existing) {
          return {
            request_id: existing.id,
            receipt_token: existing.receipt_token,
            status: existing.status,
            vehicle_type: existing.vehicle_type,
            requested_at: existing.requested_at,
            distance_meters: existing.calculated_distance_meters,
            business_name: state.business.name,
            location_name: loc.name,
          };
        }
      }

      const distance = calculateHaversineMeters(
        loc.latitude,
        loc.longitude,
        params.customerLat,
        params.customerLng
      );

      if (distance > loc.allowed_radius_meters || params.accuracyMeters > 300) {
        throw new Error('GPS verification failed');
      }

      const now = new Date().toISOString();
      const newReq: ParkingRequest = {
        id: crypto.randomUUID(),
        business_id: state.business.id,
        location_id: loc.id,
        qr_code_id: qr.id,
        receipt_token: crypto.randomUUID(),
        vehicle_type: params.vehicleType,
        customer_latitude: params.customerLat,
        customer_longitude: params.customerLng,
        location_accuracy_meters: Math.round(params.accuracyMeters),
        calculated_distance_meters: distance,
        gps_verified: true,
        status: 'pending',
        requested_at: now,
        reviewed_by: null,
        reviewed_at: null,
        rejection_reason: null,
      };

      state.requests.unshift(newReq);
      savePreviewState(state);

      return {
        request_id: newReq.id,
        receipt_token: newReq.receipt_token,
        status: newReq.status,
        vehicle_type: newReq.vehicle_type,
        requested_at: newReq.requested_at,
        distance_meters: newReq.calculated_distance_meters,
        business_name: state.business.name,
        location_name: loc.name,
      };
    }

    const { data, error } = await supabase.rpc('create_parking_request', {
      p_qr_token: params.qrToken,
      p_vehicle_type: params.vehicleType,
      p_customer_lat: params.customerLat,
      p_customer_lng: params.customerLng,
      p_accuracy_meters: params.accuracyMeters,
      p_existing_receipt_token: params.existingReceiptToken ?? null,
    });
    if (error) throw error;
    return data as CreatedRequestResponse;
  },

  async getCustomerRequestStatus(
    receiptToken: string
  ): Promise<CustomerRequestStatusResponse> {
    if (!isSupabaseConfigured) {
      const state = loadPreviewState();
      const req = state.requests.find((r) => r.receipt_token === receiptToken);
      if (!req) {
        return { found: false };
      }
      const loc = state.locations.find((l) => l.id === req.location_id);
      const session = state.sessions.find((s) => s.request_id === req.id);
      const payment = session
        ? state.payments.find((p) => p.session_id === session.id)
        : undefined;

      return {
        found: true,
        request_id: req.id,
        receipt_token: req.receipt_token,
        request_status: req.status,
        rejection_reason: req.rejection_reason,
        vehicle_type: req.vehicle_type,
        requested_at: req.requested_at,
        distance_meters: req.calculated_distance_meters,
        business_name: state.business?.name || 'Parking Business',
        location_name: loc?.name || 'Main Entrance',
        location_address: loc?.address || '',
        timezone: loc?.timezone || 'Asia/Phnom_Penh',
        session: session
          ? {
              session_id: session.id,
              parking_code: session.parking_code,
              status: session.status,
              entry_time: session.entry_time,
              exit_time: session.exit_time,
              calculated_fee: session.calculated_fee,
              payment_status: session.payment_status,
              pricing_snapshot: session.pricing_snapshot,
              payment_method: payment?.payment_method || null,
            }
          : null,
      };
    }

    const { data, error } = await supabase.rpc('get_customer_request_status', {
      p_receipt_token: receiptToken,
    });
    if (error) throw error;
    return data as CustomerRequestStatusResponse;
  },
};

