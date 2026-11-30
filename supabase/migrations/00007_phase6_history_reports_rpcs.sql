-- ============================================================================
-- PHASE 6: PARKING HISTORY & ANALYTICS REPORTS RPC FUNCTIONS
-- Multi-tenant historical search and Daily / Weekly / Monthly business analytics
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Search Historical Parking Sessions (Staff Page 4 — Section 6.2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_parking_history(
  p_business_id UUID,
  p_parking_code VARCHAR DEFAULT NULL,
  p_entry_date DATE DEFAULT NULL,
  p_vehicle_type VARCHAR DEFAULT NULL,
  p_status VARCHAR DEFAULT NULL,
  p_recovered_only BOOLEAN DEFAULT FALSE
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
        'location_name', pl.name
      )
      ORDER BY ps.entry_time DESC
    ),
    '[]'::jsonb
  ) INTO v_results
  FROM public.parking_sessions ps
  JOIN public.parking_locations pl ON pl.id = ps.location_id
  WHERE ps.business_id = p_business_id
    AND (p_parking_code IS NULL OR p_parking_code = '' OR ps.parking_code ILIKE '%' || trim(p_parking_code) || '%')
    AND (p_vehicle_type IS NULL OR p_vehicle_type = '' OR ps.vehicle_type = p_vehicle_type)
    AND (p_status IS NULL OR p_status = '' OR ps.status = p_status)
    AND (p_entry_date IS NULL OR (ps.entry_time AT TIME ZONE pl.timezone)::DATE = p_entry_date)
    AND (NOT p_recovered_only OR ps.lost_ticket_recovered = TRUE);

  RETURN v_results;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Get Business Reports & Statistics (Staff Page 5 — Section 6.2 & 10)
-- Supports period: 'daily' (last 24h / today), 'weekly' (last 7 days), 'monthly' (last 30 days)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_parking_reports(
  p_business_id UUID,
  p_period VARCHAR DEFAULT 'weekly'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start_time TIMESTAMPTZ;
  v_total_sessions INTEGER;
  v_completed_sessions INTEGER;
  v_active_sessions INTEGER;
  v_motorcycle_count INTEGER;
  v_car_count INTEGER;
  v_recovered_count INTEGER;
  v_total_revenue DECIMAL;
  v_avg_duration_minutes DECIMAL;
BEGIN
  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Unauthorized: Only owners and managers can view reports';
  END IF;

  IF p_period = 'daily' THEN
    v_start_time := date_trunc('day', NOW());
  ELSIF p_period = 'monthly' THEN
    v_start_time := NOW() - INTERVAL '30 days';
  ELSE
    v_start_time := NOW() - INTERVAL '7 days';
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'completed'),
    COUNT(*) FILTER (WHERE status = 'active'),
    COUNT(*) FILTER (WHERE vehicle_type = 'motorcycle'),
    COUNT(*) FILTER (WHERE vehicle_type = 'car'),
    COUNT(*) FILTER (WHERE lost_ticket_recovered = TRUE),
    COALESCE(
      AVG(
        EXTRACT(EPOCH FROM (COALESCE(exit_time, NOW()) - entry_time)) / 60.0
      ),
      0
    )
  INTO
    v_total_sessions,
    v_completed_sessions,
    v_active_sessions,
    v_motorcycle_count,
    v_car_count,
    v_recovered_count,
    v_avg_duration_minutes
  FROM public.parking_sessions
  WHERE business_id = p_business_id
    AND entry_time >= v_start_time;

  SELECT COALESCE(SUM(amount), 0)
  INTO v_total_revenue
  FROM public.payments
  WHERE business_id = p_business_id
    AND status = 'paid'
    AND paid_at >= v_start_time;

  RETURN jsonb_build_object(
    'period', p_period,
    'start_time', v_start_time,
    'total_sessions', v_total_sessions,
    'completed_sessions', v_completed_sessions,
    'active_sessions', v_active_sessions,
    'motorcycle_count', v_motorcycle_count,
    'car_count', v_car_count,
    'recovered_count', v_recovered_count,
    'total_revenue', round(v_total_revenue, 2),
    'avg_duration_minutes', round(v_avg_duration_minutes, 1)
  );
END;
$$;

