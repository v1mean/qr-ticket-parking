-- ============================================================================
-- PHASE 7: PLATFORM ADMINISTRATOR RPC FUNCTIONS
-- Centralized SaaS administration with strict system_role = 'platform_admin' checks
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Get Platform-Level Aggregate Statistics (Section 6.3 & 10)
-- Does not expose private customer parking codes or individual business secrets
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_platform_statistics()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_businesses INTEGER;
  v_active_businesses INTEGER;
  v_suspended_businesses INTEGER;
  v_total_locations INTEGER;
  v_total_sessions INTEGER;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Platform Administrator privileges required';
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'active'),
    COUNT(*) FILTER (WHERE status = 'suspended')
  INTO
    v_total_businesses,
    v_active_businesses,
    v_suspended_businesses
  FROM public.businesses;

  SELECT COUNT(*) INTO v_total_locations FROM public.parking_locations;
  SELECT COUNT(*) INTO v_total_sessions FROM public.parking_sessions;

  RETURN jsonb_build_object(
    'total_businesses', v_total_businesses,
    'active_businesses', v_active_businesses,
    'suspended_businesses', v_suspended_businesses,
    'total_locations', v_total_locations,
    'total_sessions', v_total_sessions
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Get Registered Businesses List with Aggregate Counts (Section 10)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_business_list(
  p_search VARCHAR DEFAULT NULL,
  p_status VARCHAR DEFAULT NULL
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
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Platform Administrator privileges required';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'name', b.name,
        'email', b.email,
        'phone', b.phone,
        'address', b.address,
        'preferred_language', b.preferred_language,
        'status', b.status,
        'created_at', b.created_at,
        'locations_count', (
          SELECT COUNT(*) FROM public.parking_locations pl WHERE pl.business_id = b.id
        ),
        'members_count', (
          SELECT COUNT(*) FROM public.business_members bm WHERE bm.business_id = b.id AND bm.status = 'active'
        ),
        'sessions_count', (
          SELECT COUNT(*) FROM public.parking_sessions ps WHERE ps.business_id = b.id
        )
      )
      ORDER BY b.created_at DESC
    ),
    '[]'::jsonb
  ) INTO v_results
  FROM public.businesses b
  WHERE (
    p_search IS NULL
    OR p_search = ''
    OR b.name ILIKE '%' || trim(p_search) || '%'
    OR b.email ILIKE '%' || trim(p_search) || '%'
  )
  AND (
    p_status IS NULL
    OR p_status = ''
    OR b.status = p_status
  );

  RETURN v_results;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Suspend Business Account (Section 10)
-- Immediately blocks customer check-in and staff operations via RLS & RPC checks
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.suspend_business(
  p_business_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_biz public.businesses;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Platform Administrator privileges required';
  END IF;

  UPDATE public.businesses
  SET status = 'suspended',
      updated_at = NOW()
  WHERE id = p_business_id
  RETURNING * INTO v_biz;

  IF v_biz.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_biz.id,
    v_admin_id,
    'platform.business_suspended',
    'business',
    v_biz.id,
    jsonb_build_object(
      'business_name', v_biz.name,
      'reason', p_reason
    )
  );

  RETURN v_biz;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Reactivate Suspended Business Account (Section 10)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reactivate_business(
  p_business_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_biz public.businesses;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Platform Administrator privileges required';
  END IF;

  UPDATE public.businesses
  SET status = 'active',
      updated_at = NOW()
  WHERE id = p_business_id
  RETURNING * INTO v_biz;

  IF v_biz.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  INSERT INTO public.audit_logs (
    business_id, user_id, action, entity_type, entity_id, details
  )
  VALUES (
    v_biz.id,
    v_admin_id,
    'platform.business_reactivated',
    'business',
    v_biz.id,
    jsonb_build_object(
      'business_name', v_biz.name,
      'reason', p_reason
    )
  );

  RETURN v_biz;
END;
$$;

