-- ============================================================================
-- PHASE 2: AUTHENTICATION & BUSINESS MANAGEMENT RPC FUNCTIONS
-- Atomic server-side operations with authorization & audit logging
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Register a new business for the currently authenticated user (Owner)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_business_with_owner(
  p_business_name VARCHAR,
  p_owner_name VARCHAR,
  p_email VARCHAR,
  p_phone VARCHAR,
  p_address TEXT,
  p_preferred_language VARCHAR DEFAULT 'en'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_business_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to register a business';
  END IF;

  -- Ensure profile exists and is updated with owner info
  INSERT INTO public.profiles (id, full_name, phone, preferred_language)
  VALUES (v_user_id, p_owner_name, p_phone, p_preferred_language)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
        preferred_language = EXCLUDED.preferred_language,
        updated_at = NOW();

  -- Create business record
  INSERT INTO public.businesses (
    name, email, phone, address, preferred_language, status
  )
  VALUES (
    p_business_name, p_email, p_phone, p_address, p_preferred_language, 'active'
  )
  RETURNING id INTO v_business_id;

  -- Link user as business owner
  INSERT INTO public.business_members (
    business_id, user_id, role, status
  )
  VALUES (
    v_business_id, v_user_id, 'owner', 'active'
  );

  -- Record audit log
  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_business_id,
    v_user_id,
    'business.registered',
    'business',
    v_business_id,
    jsonb_build_object('name', p_business_name, 'email', p_email)
  );

  RETURN v_business_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Configure parking location, default rates, and initial QR code
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.configure_parking_location(
  p_business_id UUID,
  p_location_id UUID DEFAULT NULL,
  p_name VARCHAR DEFAULT 'Main Entrance',
  p_address TEXT DEFAULT '',
  p_latitude DECIMAL DEFAULT 11.5564,
  p_longitude DECIMAL DEFAULT 104.9282,
  p_allowed_radius_meters INTEGER DEFAULT 100,
  p_parking_type VARCHAR DEFAULT 'free',
  p_timezone VARCHAR DEFAULT 'Asia/Phnom_Penh',
  p_status VARCHAR DEFAULT 'active'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_loc_id UUID;
BEGIN
  IF NOT public.has_business_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Unauthorized: Only business owners can configure locations';
  END IF;

  IF p_location_id IS NULL THEN
    INSERT INTO public.parking_locations (
      business_id, name, address, latitude, longitude,
      allowed_radius_meters, parking_type, timezone, status
    )
    VALUES (
      p_business_id, p_name, p_address, p_latitude, p_longitude,
      p_allowed_radius_meters, p_parking_type, p_timezone, p_status
    )
    RETURNING id INTO v_loc_id;

    -- Initialize default rates for motorcycle and car
    INSERT INTO public.parking_rates (
      business_id, location_id, vehicle_type, pricing_type, base_price, rounding_method, currency
    )
    VALUES
      (p_business_id, v_loc_id, 'motorcycle', CASE WHEN p_parking_type = 'free' THEN 'free' ELSE 'fixed' END, CASE WHEN p_parking_type = 'free' THEN 0 ELSE 0.25 END, 'ceil_hour', 'USD'),
      (p_business_id, v_loc_id, 'car', CASE WHEN p_parking_type = 'free' THEN 'free' ELSE 'hourly' END, CASE WHEN p_parking_type = 'free' THEN 0 ELSE 0.50 END, 'ceil_hour', 'USD')
    ON CONFLICT (location_id, vehicle_type) DO NOTHING;

    -- Generate initial active QR code for the new location
    INSERT INTO public.parking_qr_codes (location_id, qr_token, status)
    VALUES (v_loc_id, encode(gen_random_bytes(24), 'hex'), 'active');

    INSERT INTO public.audit_logs (
      business_id, user_id, action, entity_type, entity_id, details
    )
    VALUES (
      p_business_id, v_user_id, 'location.created', 'parking_location', v_loc_id,
      jsonb_build_object('name', p_name, 'radius_meters', p_allowed_radius_meters, 'parking_type', p_parking_type)
    );
  ELSE
    UPDATE public.parking_locations
    SET name = p_name,
        address = p_address,
        latitude = p_latitude,
        longitude = p_longitude,
        allowed_radius_meters = p_allowed_radius_meters,
        parking_type = p_parking_type,
        timezone = p_timezone,
        status = p_status,
        updated_at = NOW()
    WHERE id = p_location_id AND business_id = p_business_id
    RETURNING id INTO v_loc_id;

    INSERT INTO public.audit_logs (
      business_id, user_id, action, entity_type, entity_id, details
    )
    VALUES (
      p_business_id, v_user_id, 'location.updated', 'parking_location', v_loc_id,
      jsonb_build_object('name', p_name, 'radius_meters', p_allowed_radius_meters, 'parking_type', p_parking_type, 'status', p_status)
    );
  END IF;

  RETURN v_loc_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Regenerate or Revoke QR Code for a Location
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.regenerate_parking_qr(
  p_location_id UUID
)
RETURNS public.parking_qr_codes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_business_id UUID;
  v_new_qr public.parking_qr_codes;
BEGIN
  SELECT business_id INTO v_business_id
  FROM public.parking_locations
  WHERE id = p_location_id;

  IF v_business_id IS NULL OR NOT public.has_business_role(v_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Unauthorized: Only business owners can regenerate QR codes';
  END IF;

  -- Revoke any currently active QR codes for this location
  UPDATE public.parking_qr_codes
  SET status = 'revoked',
      revoked_at = NOW()
  WHERE location_id = p_location_id
    AND status = 'active';

  -- Generate new cryptographically random QR code
  INSERT INTO public.parking_qr_codes (location_id, qr_token, status)
  VALUES (p_location_id, encode(gen_random_bytes(24), 'hex'), 'active')
  RETURNING * INTO v_new_qr;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_business_id, v_user_id, 'qr_code.regenerated', 'parking_qr_code', v_new_qr.id,
    jsonb_build_object('location_id', p_location_id)
  );

  RETURN v_new_qr;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_parking_qr(
  p_qr_code_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_business_id UUID;
BEGIN
  SELECT pl.business_id INTO v_business_id
  FROM public.parking_qr_codes qr
  JOIN public.parking_locations pl ON pl.id = qr.location_id
  WHERE qr.id = p_qr_code_id;

  IF v_business_id IS NULL OR NOT public.has_business_role(v_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Unauthorized: Only business owners can revoke QR codes';
  END IF;

  UPDATE public.parking_qr_codes
  SET status = 'revoked',
      revoked_at = NOW()
  WHERE id = p_qr_code_id;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_business_id, v_user_id, 'qr_code.revoked', 'parking_qr_code', p_qr_code_id,
    jsonb_build_object('revoked_at', NOW())
  );

  RETURN TRUE;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Accept Staff Invitation Token
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_staff_invitation(
  p_invite_token VARCHAR
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_invite public.staff_invitations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept staff invitation';
  END IF;

  SELECT * INTO v_invite
  FROM public.staff_invitations
  WHERE invite_token = p_invite_token
    AND status = 'pending'
    AND expires_at > NOW()
  FOR UPDATE;

  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired invitation token';
  END IF;

  INSERT INTO public.business_members (business_id, user_id, role, status)
  VALUES (v_invite.business_id, v_user_id, v_invite.role, 'active')
  ON CONFLICT (business_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = 'active';

  UPDATE public.staff_invitations
  SET status = 'accepted'
  WHERE id = v_invite.id;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_invite.business_id, v_user_id, 'staff.invitation_accepted', 'staff_invitation', v_invite.id,
    jsonb_build_object('role', v_invite.role, 'email', v_invite.email)
  );

  RETURN v_invite.business_id;
END;
$$;

