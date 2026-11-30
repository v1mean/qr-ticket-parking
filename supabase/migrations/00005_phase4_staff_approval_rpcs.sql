-- ============================================================================
-- PHASE 4: STAFF CHECK-IN APPROVAL, REJECTION & REALTIME CONFIGURATION
-- Atomic 6-digit parking code generation, pricing snapshot & session creation
-- ============================================================================

-- Enable Supabase Realtime publication for parking_requests and parking_sessions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.parking_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.parking_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Cryptographically Secure 6-Digit Code Generator (Collision-Safe per Business)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_unique_parking_code(
  p_business_id UUID
)
RETURNS VARCHAR(6)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code VARCHAR(6);
  v_random_bytes BYTEA;
  v_random_int INTEGER;
  v_attempts INTEGER := 0;
BEGIN
  LOOP
    v_attempts := v_attempts + 1;
    IF v_attempts > 50 THEN
      RAISE EXCEPTION 'Unable to generate a unique 6-digit parking code after 50 attempts';
    END IF;

    v_random_bytes := gen_random_bytes(4);
    v_random_int := abs(
      (get_byte(v_random_bytes, 0) << 24) |
      (get_byte(v_random_bytes, 1) << 16) |
      (get_byte(v_random_bytes, 2) << 8)  |
      get_byte(v_random_bytes, 3)
    ) % 900000 + 100000;

    v_code := lpad(v_random_int::TEXT, 6, '0');

    IF NOT EXISTS (
      SELECT 1
      FROM public.parking_sessions
      WHERE business_id = p_business_id
        AND parking_code = v_code
        AND status = 'active'
    ) THEN
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Approve Parking Request (Atomic Transaction — Section 9.4)
-- Locks pending request, creates session + pricing snapshot + 6-digit code
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_parking_request(
  p_request_id UUID
)
RETURNS public.parking_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_req public.parking_requests;
  v_loc public.parking_locations;
  v_rate public.parking_rates;
  v_pricing_snapshot JSONB;
  v_code VARCHAR(6);
  v_session public.parking_sessions;
BEGIN
  -- Lock request row to prevent duplicate concurrent approvals
  SELECT * INTO v_req
  FROM public.parking_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Parking request not found';
  END IF;

  -- Verify staff member belongs to this active business
  IF NOT public.is_business_member(v_req.business_id) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission for this business';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been %', v_req.status;
  END IF;

  SELECT * INTO v_loc
  FROM public.parking_locations
  WHERE id = v_req.location_id AND status = 'active';

  IF v_loc.id IS NULL THEN
    RAISE EXCEPTION 'Parking location is no longer active';
  END IF;

  -- Build historical pricing snapshot for this vehicle type
  SELECT * INTO v_rate
  FROM public.parking_rates
  WHERE location_id = v_loc.id
    AND vehicle_type = v_req.vehicle_type
    AND is_active = TRUE
  LIMIT 1;

  IF v_loc.parking_type = 'free' OR v_rate.id IS NULL OR v_rate.pricing_type = 'free' THEN
    v_pricing_snapshot := jsonb_build_object(
      'pricing_type', 'free',
      'base_price', 0,
      'additional_hour_price', NULL,
      'maximum_daily_price', NULL,
      'rounding_method', 'ceil_hour',
      'currency', COALESCE(v_rate.currency, 'USD')
    );
  ELSE
    v_pricing_snapshot := jsonb_build_object(
      'pricing_type', v_rate.pricing_type,
      'base_price', v_rate.base_price,
      'additional_hour_price', v_rate.additional_hour_price,
      'maximum_daily_price', v_rate.maximum_daily_price,
      'rounding_method', v_rate.rounding_method,
      'currency', v_rate.currency
    );
  END IF;

  -- Generate unique 6-digit parking code
  v_code := public.generate_unique_parking_code(v_req.business_id);

  -- Update request status
  UPDATE public.parking_requests
  SET status = 'approved',
      reviewed_by = v_user_id,
      reviewed_at = NOW()
  WHERE id = v_req.id;

  -- Create official parking session
  INSERT INTO public.parking_sessions (
    business_id,
    location_id,
    request_id,
    receipt_token,
    parking_code,
    vehicle_type,
    entry_time,
    status,
    approved_by,
    pricing_snapshot,
    calculated_fee,
    payment_status
  )
  VALUES (
    v_req.business_id,
    v_req.location_id,
    v_req.id,
    v_req.receipt_token,
    v_code,
    v_req.vehicle_type,
    NOW(),
    'active',
    v_user_id,
    v_pricing_snapshot,
    CASE WHEN (v_pricing_snapshot->>'pricing_type') = 'free' THEN 0 ELSE NULL END,
    CASE WHEN (v_pricing_snapshot->>'pricing_type') = 'free' THEN 'waived' ELSE 'pending' END
  )
  RETURNING * INTO v_session;

  -- Record audit log
  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_req.business_id,
    v_user_id,
    'request.approved',
    'parking_session',
    v_session.id,
    jsonb_build_object(
      'request_id', v_req.id,
      'parking_code', v_code,
      'vehicle_type', v_req.vehicle_type
    )
  );

  RETURN v_session;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Reject Parking Request (Atomic Transaction)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_parking_request(
  p_request_id UUID,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.parking_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_req public.parking_requests;
BEGIN
  SELECT * INTO v_req
  FROM public.parking_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Parking request not found';
  END IF;

  IF NOT public.is_business_member(v_req.business_id) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission for this business';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been %', v_req.status;
  END IF;

  UPDATE public.parking_requests
  SET status = 'rejected',
      reviewed_by = v_user_id,
      reviewed_at = NOW(),
      rejection_reason = p_rejection_reason
  WHERE id = v_req.id
  RETURNING * INTO v_req;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_req.business_id,
    v_user_id,
    'request.rejected',
    'parking_request',
    v_req.id,
    jsonb_build_object(
      'vehicle_type', v_req.vehicle_type,
      'reason', p_rejection_reason
    )
  );

  RETURN v_req;
END;
$$;

