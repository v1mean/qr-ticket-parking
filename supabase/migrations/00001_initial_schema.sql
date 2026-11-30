-- ============================================================================
-- PHASE 1: INITIAL DATABASE SCHEMA
-- Digital Parking Management System (Multi-tenant SaaS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- UTILITY TRIGGER: Automatic updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8.1 businesses
-- ----------------------------------------------------------------------------
CREATE TABLE public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  logo_url TEXT,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  address TEXT NOT NULL,
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'km')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8.2 profiles (References auth.users + Improvement #1: system_role)
-- ----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'km')),
  system_role VARCHAR(30) NOT NULL DEFAULT 'user' CHECK (system_role IN ('user', 'platform_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Prevent non-admin users from self-elevating system_role
CREATE OR REPLACE FUNCTION public.protect_profile_system_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.system_role IS DISTINCT FROM OLD.system_role THEN
    IF current_setting('request.jwt.claim.role', true) = 'authenticated' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND system_role = 'platform_admin'
      ) THEN
        RAISE EXCEPTION 'Unauthorized: Cannot modify system_role';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_profile_system_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_system_role();

-- Automatically create profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, preferred_language)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'phone',
    COALESCE(NEW.raw_user_meta_data->>'preferred_language', 'en')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 8.3 business_members
-- ----------------------------------------------------------------------------
CREATE TABLE public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'manager', 'staff')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deactivated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uniq_business_user_membership UNIQUE (business_id, user_id)
);

CREATE INDEX idx_business_members_user_id ON public.business_members(user_id);
CREATE INDEX idx_business_members_business_id ON public.business_members(business_id);

-- Staff Invitations (Improvement #5)
CREATE TABLE public.staff_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('manager', 'staff')),
  invite_token VARCHAR(128) NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by UUID NOT NULL REFERENCES public.profiles(id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8.4 parking_locations (Includes Improvement #4: parking_type)
-- ----------------------------------------------------------------------------
CREATE TABLE public.parking_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  latitude DECIMAL(10, 7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10, 7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  allowed_radius_meters INTEGER NOT NULL DEFAULT 100 CHECK (allowed_radius_meters BETWEEN 10 AND 5000),
  parking_type VARCHAR(20) NOT NULL DEFAULT 'free' CHECK (parking_type IN ('free', 'paid')),
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Phnom_Penh',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_parking_locations_business_id ON public.parking_locations(business_id);

CREATE TRIGGER set_parking_locations_updated_at
  BEFORE UPDATE ON public.parking_locations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8.5 parking_qr_codes
-- ----------------------------------------------------------------------------
CREATE TABLE public.parking_qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  qr_token VARCHAR(128) NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_parking_qr_codes_location_id ON public.parking_qr_codes(location_id);
CREATE INDEX idx_parking_qr_codes_qr_token ON public.parking_qr_codes(qr_token);

-- ----------------------------------------------------------------------------
-- 8.6 parking_requests (Includes Improvement #2: receipt_token)
-- ----------------------------------------------------------------------------
CREATE TABLE public.parking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  qr_code_id UUID NOT NULL REFERENCES public.parking_qr_codes(id) ON DELETE RESTRICT,
  receipt_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('motorcycle', 'car')),
  customer_latitude DECIMAL(10, 7) NOT NULL,
  customer_longitude DECIMAL(10, 7) NOT NULL,
  location_accuracy_meters DECIMAL(10, 2) NOT NULL,
  calculated_distance_meters DECIMAL(10, 2) NOT NULL,
  gps_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT
);

CREATE INDEX idx_parking_requests_business_status ON public.parking_requests(business_id, status);
CREATE INDEX idx_parking_requests_receipt_token ON public.parking_requests(receipt_token);

-- ----------------------------------------------------------------------------
-- 8.7 parking_sessions (Includes Improvement #2 & #3: receipt_token & active code index)
-- ----------------------------------------------------------------------------
CREATE TABLE public.parking_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  request_id UUID NOT NULL UNIQUE REFERENCES public.parking_requests(id) ON DELETE RESTRICT,
  receipt_token UUID NOT NULL UNIQUE,
  parking_code VARCHAR(6) NOT NULL CHECK (parking_code ~ '^[0-9]{6}$'),
  vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('motorcycle', 'car')),
  entry_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exit_time TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled', 'disputed')),
  approved_by UUID NOT NULL REFERENCES public.profiles(id),
  completed_by UUID REFERENCES public.profiles(id),
  pricing_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  calculated_fee DECIMAL(12, 2),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'waived', 'refunded')),
  lost_ticket_recovered BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce uniqueness of 6-digit parking_code among active sessions per business (Improvement #3)
CREATE UNIQUE INDEX uniq_active_parking_code
  ON public.parking_sessions (business_id, parking_code)
  WHERE status = 'active';

CREATE INDEX idx_parking_sessions_business_status ON public.parking_sessions(business_id, status);
CREATE INDEX idx_parking_sessions_entry_time ON public.parking_sessions(business_id, entry_time DESC);

CREATE TRIGGER set_parking_sessions_updated_at
  BEFORE UPDATE ON public.parking_sessions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Rate-limiting table for 6-digit code lookups (Improvement #3 / Section 13.4)
CREATE TABLE public.code_lookup_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempted_code VARCHAR(6) NOT NULL,
  was_successful BOOLEAN NOT NULL DEFAULT FALSE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_code_lookup_attempts_user_time
  ON public.code_lookup_attempts(business_id, user_id, attempted_at DESC);

-- ----------------------------------------------------------------------------
-- 8.8 parking_rates
-- ----------------------------------------------------------------------------
CREATE TABLE public.parking_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('motorcycle', 'car')),
  pricing_type VARCHAR(20) NOT NULL DEFAULT 'free' CHECK (pricing_type IN ('free', 'fixed', 'hourly', 'daily')),
  base_price DECIMAL(12, 2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  additional_hour_price DECIMAL(12, 2) CHECK (additional_hour_price IS NULL OR additional_hour_price >= 0),
  maximum_daily_price DECIMAL(12, 2) CHECK (maximum_daily_price IS NULL OR maximum_daily_price >= 0),
  rounding_method VARCHAR(20) NOT NULL DEFAULT 'ceil_hour' CHECK (rounding_method IN ('exact_minute', 'ceil_15min', 'ceil_30min', 'ceil_hour')),
  currency VARCHAR(10) NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'KHR')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uniq_location_vehicle_rate UNIQUE (location_id, vehicle_type)
);

CREATE INDEX idx_parking_rates_business_location ON public.parking_rates(business_id, location_id);

CREATE TRIGGER set_parking_rates_updated_at
  BEFORE UPDATE ON public.parking_rates
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8.9 payments
-- ----------------------------------------------------------------------------
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.parking_sessions(id) ON DELETE RESTRICT,
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'KHR')),
  payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('cash', 'bank_transfer', 'other', 'free', 'waived')),
  status VARCHAR(20) NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid', 'waived', 'refunded')),
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  paid_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_business_session ON public.payments(business_id, session_id);

-- ----------------------------------------------------------------------------
-- 8.10 audit_logs
-- ----------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_business_created ON public.audit_logs(business_id, created_at DESC);

