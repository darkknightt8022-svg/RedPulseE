-- ============================================================================
-- Migration 000400: Functions, Triggers, Automatic Urgency & Audit Logging
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Generic updated_at trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hospitals_updated_at BEFORE UPDATE ON public.hospitals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_blood_banks_updated_at BEFORE UPDATE ON public.blood_banks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_donors_updated_at BEFORE UPDATE ON public.donors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_blood_inventory_updated_at BEFORE UPDATE ON public.blood_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_blood_requests_updated_at BEFORE UPDATE ON public.blood_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_request_matches_updated_at BEFORE UPDATE ON public.request_matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_request_responses_updated_at BEFORE UPDATE ON public.request_responses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_donor_appointments_updated_at BEFORE UPDATE ON public.donor_appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Auth User -> Profile Sync (Blocks public 'admin' self-registration)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_requested_role TEXT;
  v_safe_role public.user_role;
  v_full_name TEXT;
BEGIN
  v_requested_role := lower(coalesce(NEW.raw_user_meta_data->>'role', 'donor'));

  -- Never allow 'admin' role assignment through public signup metadata
  IF v_requested_role IN ('hospital', 'blood_bank', 'donor') THEN
    v_safe_role := v_requested_role::public.user_role;
  ELSE
    v_safe_role := 'donor'::public.user_role;
  END IF;

  v_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (id, role, full_name, email, phone)
  VALUES (
    NEW.id,
    v_safe_role,
    v_full_name,
    coalesce(NEW.email, ''),
    nullif(trim(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Prevent Self-Escalation of Role or Verification Status
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_jwt_role TEXT := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Allow service_role or direct postgres/admin migrations
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Unauthorized: role cannot be modified by user';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Unauthorized: account active status can only be modified by an administrator';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_prevent_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

CREATE OR REPLACE FUNCTION public.prevent_institution_self_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_jwt_role TEXT := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_is_admin BOOLEAN := false;
BEGIN
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.is_active = true
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
      NEW.verified_at := NULL;
      NEW.verified_by := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
         OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
         OR NEW.verified_by IS DISTINCT FROM OLD.verified_by THEN
        RAISE EXCEPTION 'Unauthorized: only administrators can modify verification status';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_hospitals_verification_guard
  BEFORE INSERT OR UPDATE ON public.hospitals
  FOR EACH ROW EXECUTE FUNCTION public.prevent_institution_self_verification();

CREATE TRIGGER trg_blood_banks_verification_guard
  BEFORE INSERT OR UPDATE ON public.blood_banks
  FOR EACH ROW EXECUTE FUNCTION public.prevent_institution_self_verification();

-- ----------------------------------------------------------------------------
-- 4. Server-Side Automatic Urgency Calculation
-- Routine: > 24h | Urgent: 6-24h | Emergency: 0-6h | Expired: <= 0
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_urgency_from_timestamp(p_required_at TIMESTAMPTZ)
RETURNS public.urgency_level
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_remaining INTERVAL;
BEGIN
  v_remaining := p_required_at - now();

  IF v_remaining <= INTERVAL '0 seconds' THEN
    RETURN 'expired'::public.urgency_level;
  ELSIF v_remaining <= INTERVAL '6 hours' THEN
    RETURN 'emergency'::public.urgency_level;
  ELSIF v_remaining <= INTERVAL '24 hours' THEN
    RETURN 'urgent'::public.urgency_level;
  ELSE
    RETURN 'routine'::public.urgency_level;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_blood_request_urgency()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Never trust frontend-supplied urgency; always compute server-side
  NEW.urgency := public.compute_urgency_from_timestamp(NEW.required_at);

  IF TG_OP = 'INSERT' AND NEW.urgency = 'expired' THEN
    RAISE EXCEPTION 'Required date and time must be in the future';
  END IF;

  IF NEW.urgency = 'expired' AND NEW.status NOT IN ('fulfilled', 'cancelled', 'expired') THEN
    NEW.status := 'expired';
  END IF;

  IF NEW.status = 'fulfilled' AND NEW.fulfilled_at IS NULL THEN
    NEW.fulfilled_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_blood_requests_compute_urgency
  BEFORE INSERT OR UPDATE ON public.blood_requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_blood_request_urgency();

-- ----------------------------------------------------------------------------
-- 5. Blood Inventory Expiry & Availability Guard
-- Expired, reserved, quarantined, or discarded stock is never treated as available.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_blood_inventory_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.expiry_date < CURRENT_DATE THEN
    NEW.status := 'expired';
  ELSIF NEW.status NOT IN ('quarantined', 'discarded', 'expired') THEN
    IF (NEW.total_units - NEW.reserved_units) <= 0 THEN
      NEW.status := 'reserved';
    ELSIF (NEW.total_units - NEW.reserved_units) <= 3 THEN
      NEW.status := 'low_stock';
    ELSE
      NEW.status := 'available';
    END IF;
  END IF;

  NEW.last_updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_blood_inventory_before_write
  BEFORE INSERT OR UPDATE ON public.blood_inventory
  FOR EACH ROW EXECUTE FUNCTION public.trg_blood_inventory_guard();

CREATE OR REPLACE FUNCTION public.trg_sync_blood_bank_inventory_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bank_id UUID;
BEGIN
  v_bank_id := COALESCE(NEW.blood_bank_id, OLD.blood_bank_id);
  UPDATE public.blood_banks
  SET last_inventory_updated_at = now()
  WHERE id = v_bank_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_blood_inventory_after_change
  AFTER INSERT OR UPDATE OR DELETE ON public.blood_inventory
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_blood_bank_inventory_timestamp();

-- ----------------------------------------------------------------------------
-- 6. Donor Appointment Completion -> Update Donation History & Eligibility
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_donor_appointment_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_donation_date DATE;
BEGIN
  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed') THEN
    IF NEW.completed_at IS NULL THEN
      UPDATE public.donor_appointments
      SET completed_at = now()
      WHERE id = NEW.id;
    END IF;

    v_donation_date := COALESCE(NEW.completed_at::date, CURRENT_DATE);

    UPDATE public.donors
    SET
      last_donation_date = v_donation_date,
      next_eligible_date = v_donation_date + 90,
      total_donations = total_donations + 1
    WHERE id = NEW.donor_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donor_appointments_completed
  AFTER UPDATE ON public.donor_appointments
  FOR EACH ROW EXECUTE FUNCTION public.trg_donor_appointment_completed();

-- ----------------------------------------------------------------------------
-- 7. Automatic Audit Logging Triggers for Critical Actions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID;
  v_actor_role public.user_role;
  v_action TEXT;
  v_entity_id UUID;
  v_old JSONB;
  v_new JSONB;
BEGIN
  v_actor_id := (SELECT auth.uid());
  IF v_actor_id IS NOT NULL THEN
    SELECT role INTO v_actor_role FROM public.profiles WHERE id = v_actor_id;
  END IF;

  v_action := TG_TABLE_NAME || '.' || lower(TG_OP);
  v_entity_id := COALESCE(NEW.id, OLD.id);
  v_old := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_new := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;

  INSERT INTO public.audit_logs (
    actor_profile_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  ) VALUES (
    v_actor_id,
    v_actor_role,
    v_action,
    TG_TABLE_NAME,
    v_entity_id,
    v_old,
    v_new
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER audit_hospitals_changes
  AFTER INSERT OR UPDATE ON public.hospitals
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE TRIGGER audit_blood_banks_changes
  AFTER INSERT OR UPDATE ON public.blood_banks
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE TRIGGER audit_blood_inventory_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.blood_inventory
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE TRIGGER audit_blood_requests_changes
  AFTER INSERT OR UPDATE ON public.blood_requests
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE TRIGGER audit_request_responses_changes
  AFTER INSERT ON public.request_responses
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE TRIGGER audit_donor_appointments_changes
  AFTER INSERT OR UPDATE ON public.donor_appointments
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
