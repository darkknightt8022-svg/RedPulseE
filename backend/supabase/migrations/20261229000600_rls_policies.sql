-- ============================================================================
-- Migration 000600: Comprehensive Row Level Security (RLS) Policies
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER with locked search_path)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_hospital_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.hospitals
  WHERE profile_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_verified_hospital()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hospitals
    WHERE profile_id = (SELECT auth.uid())
      AND verification_status = 'verified'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_blood_bank_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.blood_banks
  WHERE profile_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_verified_blood_bank()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blood_banks
    WHERE profile_id = (SELECT auth.uid())
      AND verification_status = 'verified'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_donor_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.donors
  WHERE profile_id = (SELECT auth.uid())
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donor_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. profiles policies
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (id = (SELECT auth.uid()) OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. hospitals policies
-- ----------------------------------------------------------------------------
CREATE POLICY "hospitals_select_own_verified_or_admin"
  ON public.hospitals FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR verification_status = 'verified'
    OR public.is_admin()
  );

CREATE POLICY "hospitals_insert_own"
  ON public.hospitals FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'hospital'
    )
  );

CREATE POLICY "hospitals_update_own_or_admin"
  ON public.hospitals FOR UPDATE
  TO authenticated
  USING (profile_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (profile_id = (SELECT auth.uid()) OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. blood_banks policies
-- ----------------------------------------------------------------------------
CREATE POLICY "blood_banks_select_own_verified_or_admin"
  ON public.blood_banks FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR verification_status = 'verified'
    OR public.is_admin()
  );

CREATE POLICY "blood_banks_insert_own"
  ON public.blood_banks FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'blood_bank'
    )
  );

CREATE POLICY "blood_banks_update_own_or_admin"
  ON public.blood_banks FOR UPDATE
  TO authenticated
  USING (profile_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (profile_id = (SELECT auth.uid()) OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. donors policies (Strict privacy protection)
-- ----------------------------------------------------------------------------
CREATE POLICY "donors_select_own_or_admin"
  ON public.donors FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "donors_insert_own"
  ON public.donors FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'donor'
    )
  );

CREATE POLICY "donors_update_own_or_admin"
  ON public.donors FOR UPDATE
  TO authenticated
  USING (profile_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (profile_id = (SELECT auth.uid()) OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. blood_inventory policies
-- Only verified blood banks can manage their own inventory.
-- Verified hospitals & admins can view non-expired available/low_stock inventory.
-- ----------------------------------------------------------------------------
CREATE POLICY "blood_inventory_select_scoped"
  ON public.blood_inventory FOR SELECT
  TO authenticated
  USING (
    blood_bank_id = public.current_blood_bank_id()
    OR public.is_admin()
    OR (
      public.is_verified_hospital()
      AND status IN ('available', 'low_stock')
      AND expiry_date >= CURRENT_DATE
      AND EXISTS (
        SELECT 1 FROM public.blood_banks bb
        WHERE bb.id = blood_inventory.blood_bank_id
          AND bb.verification_status = 'verified'
      )
    )
  );

CREATE POLICY "blood_inventory_insert_verified_bank"
  ON public.blood_inventory FOR INSERT
  TO authenticated
  WITH CHECK (
    blood_bank_id = public.current_blood_bank_id()
    AND public.is_verified_blood_bank()
  );

CREATE POLICY "blood_inventory_update_verified_bank"
  ON public.blood_inventory FOR UPDATE
  TO authenticated
  USING (
    (blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
    OR public.is_admin()
  )
  WITH CHECK (
    (blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
    OR public.is_admin()
  );

CREATE POLICY "blood_inventory_delete_verified_bank"
  ON public.blood_inventory FOR DELETE
  TO authenticated
  USING (
    (blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- 6. blood_requests policies
-- ----------------------------------------------------------------------------
CREATE POLICY "blood_requests_select_scoped"
  ON public.blood_requests FOR SELECT
  TO authenticated
  USING (
    hospital_id = public.current_hospital_id()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.request_matches rm
      WHERE rm.request_id = blood_requests.id
        AND (
          rm.target_blood_bank_id = public.current_blood_bank_id()
          OR rm.target_hospital_id = public.current_hospital_id()
        )
    )
  );

CREATE POLICY "blood_requests_insert_verified_hospital"
  ON public.blood_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    hospital_id = public.current_hospital_id()
    AND public.is_verified_hospital()
  );

CREATE POLICY "blood_requests_update_own_verified_hospital_or_admin"
  ON public.blood_requests FOR UPDATE
  TO authenticated
  USING (
    (hospital_id = public.current_hospital_id() AND public.is_verified_hospital())
    OR public.is_admin()
  )
  WITH CHECK (
    (hospital_id = public.current_hospital_id() AND public.is_verified_hospital())
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- 7. request_matches policies
-- ----------------------------------------------------------------------------
CREATE POLICY "request_matches_select_participants"
  ON public.request_matches FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR target_blood_bank_id = public.current_blood_bank_id()
    OR target_hospital_id = public.current_hospital_id()
    OR EXISTS (
      SELECT 1 FROM public.blood_requests br
      WHERE br.id = request_matches.request_id
        AND br.hospital_id = public.current_hospital_id()
    )
  );

CREATE POLICY "request_matches_insert_owning_verified_hospital"
  ON public.request_matches FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_verified_hospital()
    AND EXISTS (
      SELECT 1 FROM public.blood_requests br
      WHERE br.id = request_matches.request_id
        AND br.hospital_id = public.current_hospital_id()
    )
  );

CREATE POLICY "request_matches_update_participants"
  ON public.request_matches FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (target_blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
    OR (target_hospital_id = public.current_hospital_id() AND public.is_verified_hospital())
    OR (
      public.is_verified_hospital()
      AND EXISTS (
        SELECT 1 FROM public.blood_requests br
        WHERE br.id = request_matches.request_id
          AND br.hospital_id = public.current_hospital_id()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (target_blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
    OR (target_hospital_id = public.current_hospital_id() AND public.is_verified_hospital())
    OR (
      public.is_verified_hospital()
      AND EXISTS (
        SELECT 1 FROM public.blood_requests br
        WHERE br.id = request_matches.request_id
          AND br.hospital_id = public.current_hospital_id()
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 8. request_responses policies
-- ----------------------------------------------------------------------------
CREATE POLICY "request_responses_select_participants"
  ON public.request_responses FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR responder_profile_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.blood_requests br
      WHERE br.id = request_responses.request_id
        AND br.hospital_id = public.current_hospital_id()
    )
  );

CREATE POLICY "request_responses_insert_verified_target"
  ON public.request_responses FOR INSERT
  TO authenticated
  WITH CHECK (
    responder_profile_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.request_matches rm
      WHERE rm.id = request_responses.match_id
        AND rm.request_id = request_responses.request_id
        AND (
          (rm.target_blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
          OR (rm.target_hospital_id = public.current_hospital_id() AND public.is_verified_hospital())
        )
    )
  );

-- ----------------------------------------------------------------------------
-- 9. donor_appointments policies
-- ----------------------------------------------------------------------------
CREATE POLICY "donor_appointments_select_participants"
  ON public.donor_appointments FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR donor_id = public.current_donor_id()
    OR blood_bank_id = public.current_blood_bank_id()
  );

CREATE POLICY "donor_appointments_insert_donor"
  ON public.donor_appointments FOR INSERT
  TO authenticated
  WITH CHECK (
    donor_id = public.current_donor_id()
    AND EXISTS (
      SELECT 1 FROM public.blood_banks bb
      WHERE bb.id = donor_appointments.blood_bank_id
        AND bb.verification_status = 'verified'
    )
  );

CREATE POLICY "donor_appointments_update_donor_or_verified_bank"
  ON public.donor_appointments FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR donor_id = public.current_donor_id()
    OR (blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
  )
  WITH CHECK (
    public.is_admin()
    OR donor_id = public.current_donor_id()
    OR (blood_bank_id = public.current_blood_bank_id() AND public.is_verified_blood_bank())
  );

-- ----------------------------------------------------------------------------
-- 10. notifications policies
-- ----------------------------------------------------------------------------
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_profile_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_profile_id = (SELECT auth.uid()))
  WITH CHECK (recipient_profile_id = (SELECT auth.uid()));

-- ----------------------------------------------------------------------------
-- 11. audit_logs policies (Admin read-only; append-only via triggers/service)
-- ----------------------------------------------------------------------------
CREATE POLICY "audit_logs_select_admin_only"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());
