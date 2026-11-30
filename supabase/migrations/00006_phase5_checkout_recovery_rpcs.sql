-- ============================================================================
-- PHASE 5: PARKING CHECKOUT, FEE CALCULATION & LOST TICKET RECOVERY RPCs
-- Authoritative server-side fee calculation, rate-limited code lookup & atomic checkout
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Server-Side Fee Calculation from Historical Pricing Snapshot (Section 9.7)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_session_fee(
  p_pricing_snapshot JSONB,
  p_entry_time TIMESTAMPTZ,
  p_exit_time TIMESTAMPTZ DEFAULT NOW()
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_pricing_type VARCHAR := COALESCE(p_pricing_snapshot->>'pricing_type', 'free');
  v_base_price DECIMAL := COALESCE((p_pricing_snapshot->>'base_price')::DECIMAL, 0);
  v_add_hour_price DECIMAL := (p_pricing_snapshot->>'additional_hour_price')::DECIMAL;
  v_max_daily DECIMAL := (p_pricing_snapshot->>'maximum_daily_price')::DECIMAL;
  v_rounding VARCHAR := COALESCE(p_pricing_snapshot->>'rounding_method', 'ceil_hour');
  v_currency VARCHAR := COALESCE(p_pricing_snapshot->>'currency', 'USD');
  v_raw_seconds DOUBLE PRECISION;
  v_duration_minutes INTEGER;
  v_rounded_minutes DECIMAL;
  v_billable_hours DECIMAL;
  v_billable_days INTEGER;
  v_fee DECIMAL := 0;
BEGIN
  v_raw_seconds := GREATEST(EXTRACT(EPOCH FROM (p_exit_time - p_entry_time)), 60);
  v_duration_minutes := CEIL(v_raw_seconds / 60.0)::INTEGER;

  IF v_pricing_type = 'free' OR v_base_price <= 0 THEN
    v_fee := 0;
    v_billable_hours := round((v_duration_minutes / 60.0)::NUMERIC, 2);
  ELSIF v_pricing_type = 'fixed' THEN
    v_fee := v_base_price;
    v_billable_hours := round((v_duration_minutes / 60.0)::NUMERIC, 2);
  ELSIF v_pricing_type = 'daily' THEN
    v_billable_days := GREATEST(CEIL(v_duration_minutes / 1440.0)::INTEGER, 1);
    v_fee := v_base_price * v_billable_days;
    v_billable_hours := round((v_duration_minutes / 60.0)::NUMERIC, 2);
  ELSE
    -- Hourly pricing with configurable rounding rules
    IF v_rounding = 'exact_minute' THEN
      v_rounded_minutes := v_duration_minutes;
    ELSIF v_rounding = 'ceil_15min' THEN
      v_rounded_minutes := CEIL(v_duration_minutes / 15.0) * 15;
    ELSIF v_rounding = 'ceil_30min' THEN
      v_rounded_minutes := CEIL(v_duration_minutes / 30.0) * 30;
    ELSE
      -- Default: ceil_hour
      v_rounded_minutes := CEIL(v_duration_minutes / 60.0) * 60;
    END IF;

    v_billable_hours := GREATEST(v_rounded_minutes / 60.0, 1);

    IF v_billable_hours <= 1 THEN
      v_fee := v_base_price;
    ELSE
      v_fee := v_base_price + (v_billable_hours - 1) * COALESCE(v_add_hour_price, v_base_price);
    END IF;
  END IF;

  -- Apply optional daily maximum cap
  IF v_max_daily IS NOT NULL AND v_max_daily > 0 AND v_fee > v_max_daily THEN
    v_fee := v_max_daily;
  END IF;

  RETURN jsonb_build_object(
    'duration_minutes', v_duration_minutes,
    'billable_hours', round(v_billable_hours, 2),
    'calculated_fee', round(v_fee, 2),
    'currency', v_currency,
    'pricing_type', v_pricing_type
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Rate-Limited 6-Digit Parking Code Lookup (Sections 9.6 & 13.4)
-- Tracks failed attempts and temporarily locks out after 5 failures in 5 mins.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lookup_parking_code(
  p_business_id UUID,
  p_parking_code VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_recent_failures INTEGER;
  v_session public.parking_sessions;
  v_loc public.parking_locations;
  v_fee_info JSONB;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Unauthorized: You do not belong to this business';
  END IF;

  -- Check brute-force rate limit (max 5 failed attempts within last 5 minutes)
  SELECT COUNT(*) INTO v_recent_failures
  FROM public.code_lookup_attempts
  WHERE business_id = p_business_id
    AND user_id = v_user_id
    AND was_successful = FALSE
    AND attempted_at > (NOW() - INTERVAL '5 minutes');

  IF v_recent_failures >= 5 THEN
    RETURN jsonb_build_object(
      'found', false,
      'locked_out', true,
      'failed_attempts', v_recent_failures,
      'message', 'Too many failed code lookup attempts. Please wait 5 minutes or use Lost Ticket Recovery.'
    );
  END IF;

  SELECT * INTO v_session
  FROM public.parking_sessions
  WHERE business_id = p_business_id
    AND parking_code = trim(p_parking_code)
    AND status = 'active'
  LIMIT 1;

  IF v_session.id IS NULL THEN
    INSERT INTO public.code_lookup_attempts (
      business_id, user_id, attempted_code, was_successful
    )
    VALUES (
      p_business_id, v_user_id, left(trim(p_parking_code), 6), FALSE
    );

    RETURN jsonb_build_object(
      'found', false,
      'locked_out', false,
      'failed_attempts', v_recent_failures + 1,
      'message', 'No active parking session found for this 6-digit code.'
    );
  END IF;

  -- Record successful lookup
  INSERT INTO public.code_lookup_attempts (
    business_id, user_id, attempted_code, was_successful
  )
  VALUES (
    p_business_id, v_user_id, v_session.parking_code, TRUE
  );

  SELECT * INTO v_loc
  FROM public.parking_locations
  WHERE id = v_session.location_id;

  v_fee_info := public.calculate_session_fee(
    v_session.pricing_snapshot,
    v_session.entry_time,
    NOW()
  );

  RETURN jsonb_build_object(
    'found', true,
    'locked_out', false,
    'session', to_jsonb(v_session),
    'location_name', COALESCE(v_loc.name, 'Main Entrance'),
    'fee_calculation', v_fee_info
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Search Active Sessions for Lost Ticket Recovery (Section 4)
-- Filters: vehicle_type, entry_date, approximate_hour, location_id
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_recoverable_sessions(
  p_business_id UUID,
  p_vehicle_type VARCHAR DEFAULT NULL,
  p_entry_date DATE DEFAULT NULL,
  p_approx_hour INTEGER DEFAULT NULL,
  p_location_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_results JSONB;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Unauthorized: You do not belong to this business';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'session', to_jsonb(ps),
        'location_name', pl.name,
        'fee_calculation', public.calculate_session_fee(ps.pricing_snapshot, ps.entry_time, NOW())
      )
      ORDER BY ps.entry_time DESC
    ),
    '[]'::jsonb
  ) INTO v_results
  FROM public.parking_sessions ps
  JOIN public.parking_locations pl ON pl.id = ps.location_id
  WHERE ps.business_id = p_business_id
    AND ps.status = 'active'
    AND (p_vehicle_type IS NULL OR p_vehicle_type = '' OR ps.vehicle_type = p_vehicle_type)
    AND (p_location_id IS NULL OR ps.location_id = p_location_id)
    AND (p_entry_date IS NULL OR (ps.entry_time AT TIME ZONE pl.timezone)::DATE = p_entry_date)
    AND (
      p_approx_hour IS NULL
      OR ABS(EXTRACT(HOUR FROM (ps.entry_time AT TIME ZONE pl.timezone)) - p_approx_hour) <= 2
    );

  RETURN v_results;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Complete Parking Session Checkout Atomically (Sections 3.3, 4 & 9.8)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_parking_checkout(
  p_session_id UUID,
  p_payment_method VARCHAR DEFAULT 'cash',
  p_waive_fee BOOLEAN DEFAULT FALSE,
  p_is_lost_ticket_recovery BOOLEAN DEFAULT FALSE,
  p_recovery_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_session public.parking_sessions;
  v_exit_time TIMESTAMPTZ := NOW();
  v_fee_info JSONB;
  v_final_fee DECIMAL;
  v_currency VARCHAR;
  v_payment_status VARCHAR;
  v_effective_method VARCHAR;
  v_payment public.payments;
BEGIN
  -- Lock session row to prevent duplicate checkout
  SELECT * INTO v_session
  FROM public.parking_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Parking session not found';
  END IF;

  IF NOT public.is_business_member(v_session.business_id) THEN
    RAISE EXCEPTION 'Unauthorized: You do not belong to this business';
  END IF;

  IF v_session.status <> 'active' THEN
    RAISE EXCEPTION 'Session is already % and cannot be checked out again', v_session.status;
  END IF;

  v_fee_info := public.calculate_session_fee(
    v_session.pricing_snapshot,
    v_session.entry_time,
    v_exit_time
  );

  v_final_fee := (v_fee_info->>'calculated_fee')::DECIMAL;
  v_currency := COALESCE(v_fee_info->>'currency', 'USD');

  IF v_final_fee <= 0 THEN
    v_payment_status := 'waived';
    v_effective_method := 'free';
    v_final_fee := 0;
  ELSIF p_waive_fee THEN
    v_payment_status := 'waived';
    v_effective_method := 'waived';
  ELSE
    v_payment_status := 'paid';
    v_effective_method := p_payment_method;
  END IF;

  -- Record payment row
  INSERT INTO public.payments (
    business_id,
    session_id,
    amount,
    currency,
    payment_method,
    status,
    recorded_by,
    paid_at
  )
  VALUES (
    v_session.business_id,
    v_session.id,
    CASE WHEN v_payment_status = 'waived' THEN 0 ELSE v_final_fee END,
    v_currency,
    v_effective_method,
    v_payment_status,
    v_user_id,
    v_exit_time
  )
  RETURNING * INTO v_payment;

  -- Mark session completed
  UPDATE public.parking_sessions
  SET exit_time = v_exit_time,
      status = 'completed',
      completed_by = v_user_id,
      calculated_fee = v_final_fee,
      payment_status = v_payment_status,
      lost_ticket_recovered = p_is_lost_ticket_recovery,
      updated_at = v_exit_time
  WHERE id = v_session.id
  RETURNING * INTO v_session;

  -- Write mandatory audit log(s)
  IF p_is_lost_ticket_recovery THEN
    INSERT INTO public.audit_logs (
      business_id, user_id, action, entity_type, entity_id, details
    )
    VALUES (
      v_session.business_id,
      v_user_id,
      'session.lost_ticket_recovered',
      'parking_session',
      v_session.id,
      jsonb_build_object(
        'parking_code', v_session.parking_code,
        'vehicle_type', v_session.vehicle_type,
        'original_entry_time', v_session.entry_time,
        'recovery_notes', p_recovery_notes
      )
    );
  END IF;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_session.business_id,
    v_user_id,
    'session.completed',
    'parking_session',
    v_session.id,
    jsonb_build_object(
      'parking_code', v_session.parking_code,
      'duration_minutes', (v_fee_info->>'duration_minutes')::INTEGER,
      'calculated_fee', v_final_fee,
      'currency', v_currency,
      'payment_status', v_payment_status,
      'payment_method', v_effective_method,
      'lost_ticket_recovered', p_is_lost_ticket_recovery
    )
  );

  RETURN jsonb_build_object(
    'session', to_jsonb(v_session),
    'payment', to_jsonb(v_payment),
    'fee_calculation', v_fee_info
  );
END;
$$;

