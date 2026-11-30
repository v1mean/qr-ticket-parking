-- ============================================================================
-- PHASE 3: CUSTOMER CHECK-IN SERVER-SIDE RPC FUNCTIONS
-- QR Validation, Authoritative Haversine GPS Verification & Request Creation
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Authoritative Haversine Distance Formula (Returns distance in meters)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.haversine_distance_meters(
  p_lat1 DECIMAL,
  p_lon1 DECIMAL,
  p_lat2 DECIMAL,
  p_lon2 DECIMAL
)
RETURNS DECIMAL
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_earth_radius_m CONSTANT DOUBLE PRECISION := 6371000.0;
  v_dlat DOUBLE PRECISION;
  v_dlon DOUBLE PRECISION;
  v_a DOUBLE PRECISION;
  v_c DOUBLE PRECISION;
BEGIN
  v_dlat := radians(p_lat2::DOUBLE PRECISION - p_lat1::DOUBLE PRECISION);
  v_dlon := radians(p_lon2::DOUBLE PRECISION - p_lon1::DOUBLE PRECISION);

  v_a := sin(v_dlat / 2.0) * sin(v_dlat / 2.0) +
         cos(radians(p_lat1::DOUBLE PRECISION)) * cos(radians(p_lat2::DOUBLE PRECISION)) *
         sin(v_dlon / 2.0) * sin(v_dlon / 2.0);

  v_c := 2.0 * atan2(sqrt(v_a), sqrt(1.0 - v_a));

  RETURN round((v_earth_radius_m * v_c)::NUMERIC, 2);
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Validate Entrance QR Code (Public Customer Operation — Section 9.1)
-- Returns only safe public business, location, and rate summary info.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_parking_qr(
  p_qr_token VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.parking_qr_codes;
  v_loc public.parking_locations;
  v_biz public.businesses;
  v_rates JSONB;
BEGIN
  SELECT * INTO v_qr
  FROM public.parking_qr_codes
  WHERE qr_token = p_qr_token;

  IF v_qr.id IS NULL THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error_code', 'INVALID_QR',
      'message', 'This QR code is not recognized.'
    );
  END IF;

  IF v_qr.status <> 'active' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error_code', 'REVOKED_QR',
      'message', 'This QR code has been revoked and is no longer active.'
    );
  END IF;

  SELECT * INTO v_loc
  FROM public.parking_locations
  WHERE id = v_qr.location_id;

  IF v_loc.id IS NULL OR v_loc.status <> 'active' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error_code', 'INACTIVE_LOCATION',
      'message', 'This parking entrance is currently inactive.'
    );
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = v_loc.business_id;

  IF v_biz.id IS NULL OR v_biz.status <> 'active' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'error_code', 'INACTIVE_BUSINESS',
      'message', 'This parking business is currently unavailable.'
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'vehicle_type', pr.vehicle_type,
        'pricing_type', pr.pricing_type,
        'base_price', pr.base_price,
        'additional_hour_price', pr.additional_hour_price,
        'maximum_daily_price', pr.maximum_daily_price,
        'currency', pr.currency
      )
    ),
    '[]'::jsonb
  ) INTO v_rates
  FROM public.parking_rates pr
  WHERE pr.location_id = v_loc.id
    AND pr.is_active = TRUE;

  RETURN jsonb_build_object(
    'valid', true,
    'business_name', v_biz.name,
    'business_logo_url', v_biz.logo_url,
    'preferred_language', v_biz.preferred_language,
    'location_name', v_loc.name,
    'location_address', v_loc.address,
    'allowed_radius_meters', v_loc.allowed_radius_meters,
    'parking_type', v_loc.parking_type,
    'timezone', v_loc.timezone,
    'rates', v_rates
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_parking_qr(VARCHAR) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Authoritative Server-Side GPS Verification (Section 9.2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_customer_location(
  p_qr_token VARCHAR,
  p_customer_lat DECIMAL,
  p_customer_lng DECIMAL,
  p_accuracy_meters DECIMAL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.parking_qr_codes;
  v_loc public.parking_locations;
  v_biz public.businesses;
  v_distance DECIMAL;
  v_max_accuracy CONSTANT DECIMAL := 300.0;
BEGIN
  IF p_customer_lat IS NULL OR p_customer_lng IS NULL
     OR p_customer_lat < -90 OR p_customer_lat > 90
     OR p_customer_lng < -180 OR p_customer_lng > 180 THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'INVALID_COORDINATES',
      'message', 'Invalid GPS coordinates received.'
    );
  END IF;

  IF p_accuracy_meters IS NULL OR p_accuracy_meters < 0 OR p_accuracy_meters > v_max_accuracy THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'POOR_ACCURACY',
      'accuracy_meters', p_accuracy_meters,
      'message', 'GPS signal accuracy is too weak. Please move to an open area near the entrance and retry.'
    );
  END IF;

  SELECT * INTO v_qr
  FROM public.parking_qr_codes
  WHERE qr_token = p_qr_token AND status = 'active';

  IF v_qr.id IS NULL THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'INVALID_QR',
      'message', 'QR code is invalid or revoked.'
    );
  END IF;

  SELECT * INTO v_loc
  FROM public.parking_locations
  WHERE id = v_qr.location_id AND status = 'active';

  IF v_loc.id IS NULL THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'INACTIVE_LOCATION',
      'message', 'Parking location is inactive.'
    );
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = v_loc.business_id AND status = 'active';

  IF v_biz.id IS NULL THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'INACTIVE_BUSINESS',
      'message', 'Parking business is unavailable.'
    );
  END IF;

  v_distance := public.haversine_distance_meters(
    v_loc.latitude,
    v_loc.longitude,
    p_customer_lat,
    p_customer_lng
  );

  IF v_distance > v_loc.allowed_radius_meters THEN
    RETURN jsonb_build_object(
      'verified', false,
      'error_code', 'OUTSIDE_RADIUS',
      'distance_meters', v_distance,
      'allowed_radius_meters', v_loc.allowed_radius_meters,
      'accuracy_meters', p_accuracy_meters,
      'message', 'You are outside the allowed parking entrance area.'
    );
  END IF;

  RETURN jsonb_build_object(
    'verified', true,
    'distance_meters', v_distance,
    'allowed_radius_meters', v_loc.allowed_radius_meters,
    'accuracy_meters', round(p_accuracy_meters, 2)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_customer_location(VARCHAR, DECIMAL, DECIMAL, DECIMAL) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Create Pending Parking Request (Section 9.3)
-- Re-verifies QR, coordinates, and vehicle type on the server and prevents duplicates.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_parking_request(
  p_qr_token VARCHAR,
  p_vehicle_type VARCHAR,
  p_customer_lat DECIMAL,
  p_customer_lng DECIMAL,
  p_accuracy_meters DECIMAL,
  p_existing_receipt_token UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.parking_qr_codes;
  v_loc public.parking_locations;
  v_biz public.businesses;
  v_existing public.parking_requests;
  v_new_req public.parking_requests;
  v_distance DECIMAL;
  v_max_accuracy CONSTANT DECIMAL := 300.0;
BEGIN
  IF p_vehicle_type NOT IN ('motorcycle', 'car') THEN
    RAISE EXCEPTION 'Unsupported vehicle type';
  END IF;

  SELECT * INTO v_qr
  FROM public.parking_qr_codes
  WHERE qr_token = p_qr_token AND status = 'active';

  IF v_qr.id IS NULL THEN
    RAISE EXCEPTION 'QR code is invalid or revoked';
  END IF;

  SELECT * INTO v_loc
  FROM public.parking_locations
  WHERE id = v_qr.location_id AND status = 'active';

  IF v_loc.id IS NULL THEN
    RAISE EXCEPTION 'Parking location is inactive';
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = v_loc.business_id AND status = 'active';

  IF v_biz.id IS NULL THEN
    RAISE EXCEPTION 'Parking business is unavailable';
  END IF;

  -- Prevent duplicate pending request if customer resubmits from same browser session
  IF p_existing_receipt_token IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.parking_requests
    WHERE receipt_token = p_existing_receipt_token
      AND location_id = v_loc.id
      AND status = 'pending';

    IF v_existing.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'request_id', v_existing.id,
        'receipt_token', v_existing.receipt_token,
        'status', v_existing.status,
        'vehicle_type', v_existing.vehicle_type,
        'requested_at', v_existing.requested_at,
        'distance_meters', v_existing.calculated_distance_meters,
        'business_name', v_biz.name,
        'location_name', v_loc.name
      );
    END IF;
  END IF;

  -- Authoritative server-side GPS verification
  IF p_customer_lat IS NULL OR p_customer_lng IS NULL
     OR p_customer_lat < -90 OR p_customer_lat > 90
     OR p_customer_lng < -180 OR p_customer_lng > 180 THEN
    RAISE EXCEPTION 'Invalid GPS coordinates';
  END IF;

  IF p_accuracy_meters IS NULL OR p_accuracy_meters < 0 OR p_accuracy_meters > v_max_accuracy THEN
    RAISE EXCEPTION 'GPS accuracy is insufficient';
  END IF;

  v_distance := public.haversine_distance_meters(
    v_loc.latitude,
    v_loc.longitude,
    p_customer_lat,
    p_customer_lng
  );

  IF v_distance > v_loc.allowed_radius_meters THEN
    RAISE EXCEPTION 'Customer coordinates are outside the allowed parking radius';
  END IF;

  INSERT INTO public.parking_requests (
    business_id,
    location_id,
    qr_code_id,
    vehicle_type,
    customer_latitude,
    customer_longitude,
    location_accuracy_meters,
    calculated_distance_meters,
    gps_verified,
    status
  )
  VALUES (
    v_biz.id,
    v_loc.id,
    v_qr.id,
    p_vehicle_type,
    p_customer_lat,
    p_customer_lng,
    round(p_accuracy_meters, 2),
    v_distance,
    TRUE,
    'pending'
  )
  RETURNING * INTO v_new_req;

  RETURN jsonb_build_object(
    'request_id', v_new_req.id,
    'receipt_token', v_new_req.receipt_token,
    'status', v_new_req.status,
    'vehicle_type', v_new_req.vehicle_type,
    'requested_at', v_new_req.requested_at,
    'distance_meters', v_new_req.calculated_distance_meters,
    'business_name', v_biz.name,
    'location_name', v_loc.name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_parking_request(VARCHAR, VARCHAR, DECIMAL, DECIMAL, DECIMAL, UUID) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Retrieve Customer Request / Receipt Status by High-Entropy receipt_token
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_customer_request_status(
  p_receipt_token UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.parking_requests;
  v_loc public.parking_locations;
  v_biz public.businesses;
  v_session public.parking_sessions;
  v_payment public.payments;
BEGIN
  SELECT * INTO v_req
  FROM public.parking_requests
  WHERE receipt_token = p_receipt_token;

  IF v_req.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_loc FROM public.parking_locations WHERE id = v_req.location_id;
  SELECT * INTO v_biz FROM public.businesses WHERE id = v_req.business_id;

  SELECT * INTO v_session
  FROM public.parking_sessions
  WHERE request_id = v_req.id;

  IF v_session.id IS NOT NULL THEN
    SELECT * INTO v_payment
    FROM public.payments
    WHERE session_id = v_session.id
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'request_id', v_req.id,
    'receipt_token', v_req.receipt_token,
    'request_status', v_req.status,
    'rejection_reason', v_req.rejection_reason,
    'vehicle_type', v_req.vehicle_type,
    'requested_at', v_req.requested_at,
    'distance_meters', v_req.calculated_distance_meters,
    'business_name', v_biz.name,
    'location_name', v_loc.name,
    'location_address', v_loc.address,
    'timezone', v_loc.timezone,
    'session', CASE WHEN v_session.id IS NULL THEN NULL ELSE jsonb_build_object(
      'session_id', v_session.id,
      'parking_code', v_session.parking_code,
      'status', v_session.status,
      'entry_time', v_session.entry_time,
      'exit_time', v_session.exit_time,
      'calculated_fee', v_session.calculated_fee,
      'payment_status', v_session.payment_status,
      'pricing_snapshot', v_session.pricing_snapshot,
      'payment_method', v_payment.payment_method
    ) END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_request_status(UUID) TO anon, authenticated;

