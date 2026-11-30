-- ============================================================================
-- PHASE 1: ROW LEVEL SECURITY (RLS) & MULTI-TENANT ISOLATION POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_lookup_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- SECURITY HELPER FUNCTIONS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- Check if current authenticated user is a Platform Administrator
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND system_role = 'platform_admin'
  );
$$;

-- Check if current user is an active member of a specific business (and business is active)
CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    JOIN public.businesses b ON b.id = bm.business_id
    WHERE bm.business_id = p_business_id
      AND bm.user_id = auth.uid()
      AND bm.status = 'active'
      AND b.status = 'active'
  );
$$;

-- Check if current user holds one of the specified roles in an active business
CREATE OR REPLACE FUNCTION public.has_business_role(p_business_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    JOIN public.businesses b ON b.id = bm.business_id
    WHERE bm.business_id = p_business_id
      AND bm.user_id = auth.uid()
      AND bm.status = 'active'
      AND b.status = 'active'
      AND bm.role = ANY(p_roles)
  );
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Users can view own profile or fellow business members"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.business_members my_bm
      JOIN public.business_members other_bm ON my_bm.business_id = other_bm.business_id
      WHERE my_bm.user_id = auth.uid()
        AND my_bm.status = 'active'
        AND other_bm.user_id = profiles.id
    )
  );

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. businesses POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Members and platform admins can view business"
  ON public.businesses FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.business_members bm
      WHERE bm.business_id = businesses.id
        AND bm.user_id = auth.uid()
        AND bm.status = 'active'
    )
  );

CREATE POLICY "Owners and platform admins can update business"
  ON public.businesses FOR UPDATE
  TO authenticated
  USING (
    public.is_platform_admin()
    OR public.has_business_role(id, ARRAY['owner'])
  )
  WITH CHECK (
    public.is_platform_admin()
    OR public.has_business_role(id, ARRAY['owner'])
  );

-- ----------------------------------------------------------------------------
-- 3. business_members POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Members can view memberships in their business"
  ON public.business_members FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_business_member(business_id)
    OR public.is_platform_admin()
  );

CREATE POLICY "Owners can manage business memberships"
  ON public.business_members FOR ALL
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 4. staff_invitations POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Owners and managers can view invitations"
  ON public.staff_invitations FOR SELECT
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'manager']));

CREATE POLICY "Owners can manage invitations"
  ON public.staff_invitations FOR ALL
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 5. parking_locations POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view locations"
  ON public.parking_locations FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR public.is_platform_admin()
  );

CREATE POLICY "Owners can manage locations"
  ON public.parking_locations FOR ALL
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 6. parking_qr_codes POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view QR codes"
  ON public.parking_qr_codes FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.parking_locations pl
      WHERE pl.id = parking_qr_codes.location_id
        AND public.is_business_member(pl.business_id)
    )
  );

CREATE POLICY "Owners can manage QR codes"
  ON public.parking_qr_codes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.parking_locations pl
      WHERE pl.id = parking_qr_codes.location_id
        AND public.has_business_role(pl.business_id, ARRAY['owner'])
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.parking_locations pl
      WHERE pl.id = parking_qr_codes.location_id
        AND public.has_business_role(pl.business_id, ARRAY['owner'])
    )
  );

-- ----------------------------------------------------------------------------
-- 7. parking_requests POLICIES
-- (Customer writes/reads go through SECURITY DEFINER RPCs; staff reads via RLS)
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view parking requests"
  ON public.parking_requests FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 8. parking_sessions POLICIES
-- (Session creation & completion go through atomic RPCs; staff reads via RLS)
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view parking sessions"
  ON public.parking_sessions FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 9. code_lookup_attempts POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Owners and managers can view lookup attempts"
  ON public.code_lookup_attempts FOR SELECT
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'manager']));

-- ----------------------------------------------------------------------------
-- 10. parking_rates POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view parking rates"
  ON public.parking_rates FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners can manage parking rates"
  ON public.parking_rates FOR ALL
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 11. payments POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "Business members can view payments"
  ON public.payments FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 12. audit_logs POLICIES
-- (Section 8.10: Audit records are append-only via RPCs and not editable by staff)
-- ----------------------------------------------------------------------------
CREATE POLICY "Owners, managers, and platform admins can view audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin()
    OR (business_id IS NOT NULL AND public.has_business_role(business_id, ARRAY['owner', 'manager']))
  );

