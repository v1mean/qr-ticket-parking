export type SystemRole = 'user' | 'platform_admin';
export type BusinessRole = 'owner' | 'manager' | 'staff';
export type BusinessStatus = 'active' | 'suspended';
export type MemberStatus = 'active' | 'deactivated';
export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';
export type LocationStatus = 'active' | 'inactive';
export type ParkingType = 'free' | 'paid';
export type QrStatus = 'active' | 'revoked';
export type VehicleType = 'motorcycle' | 'car';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'expired';
export type SessionStatus = 'active' | 'completed' | 'cancelled' | 'disputed';
export type PricingType = 'free' | 'fixed' | 'hourly' | 'daily';
export type RoundingMethod = 'exact_minute' | 'ceil_15min' | 'ceil_30min' | 'ceil_hour';
export type CurrencyCode = 'USD' | 'KHR';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'other' | 'free' | 'waived';
export type PaymentStatus = 'pending' | 'paid' | 'waived' | 'refunded';
export type SupportedLanguage = 'en' | 'km';

export interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  email: string;
  phone: string | null;
  address: string;
  preferred_language: SupportedLanguage;
  status: BusinessStatus;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  preferred_language: SupportedLanguage;
  system_role: SystemRole;
  created_at: string;
  updated_at: string;
}

export interface BusinessMember {
  id: string;
  business_id: string;
  user_id: string;
  role: BusinessRole;
  status: MemberStatus;
  created_at: string;
  profile?: Profile;
}

export interface StaffInvitation {
  id: string;
  business_id: string;
  email: string;
  full_name: string;
  role: Exclude<BusinessRole, 'owner'>;
  invite_token: string;
  status: InvitationStatus;
  invited_by: string;
  expires_at: string;
  created_at: string;
}

export interface ParkingLocation {
  id: string;
  business_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  parking_type: ParkingType;
  timezone: string;
  status: LocationStatus;
  created_at: string;
  updated_at: string;
}

export interface ParkingQrCode {
  id: string;
  location_id: string;
  qr_token: string;
  status: QrStatus;
  created_at: string;
  revoked_at: string | null;
}

export interface ParkingRequest {
  id: string;
  business_id: string;
  location_id: string;
  qr_code_id: string;
  receipt_token: string;
  vehicle_type: VehicleType;
  customer_latitude: number;
  customer_longitude: number;
  location_accuracy_meters: number;
  calculated_distance_meters: number;
  gps_verified: boolean;
  status: RequestStatus;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

export interface PricingSnapshot {
  pricing_type: PricingType;
  base_price: number;
  additional_hour_price: number | null;
  maximum_daily_price: number | null;
  rounding_method: RoundingMethod;
  currency: CurrencyCode;
}

export interface ParkingSession {
  id: string;
  business_id: string;
  location_id: string;
  request_id: string;
  receipt_token: string;
  parking_code: string;
  vehicle_type: VehicleType;
  entry_time: string;
  exit_time: string | null;
  status: SessionStatus;
  approved_by: string;
  completed_by: string | null;
  pricing_snapshot: PricingSnapshot;
  calculated_fee: number | null;
  payment_status: PaymentStatus;
  lost_ticket_recovered: boolean;
  created_at: string;
  updated_at: string;
}

export interface ParkingRate {
  id: string;
  business_id: string;
  location_id: string;
  vehicle_type: VehicleType;
  pricing_type: PricingType;
  base_price: number;
  additional_hour_price: number | null;
  maximum_daily_price: number | null;
  rounding_method: RoundingMethod;
  currency: CurrencyCode;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  business_id: string;
  session_id: string;
  amount: number;
  currency: CurrencyCode;
  payment_method: PaymentMethod;
  status: PaymentStatus;
  recorded_by: string;
  paid_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  business_id: string | null;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
