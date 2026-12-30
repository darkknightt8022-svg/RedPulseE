-- ============================================================================
-- Migration 000300: Workflows, Matching, Appointments, Notifications & Audit
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 6. blood_requests
-- ----------------------------------------------------------------------------
CREATE TABLE public.blood_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_reference TEXT NOT NULL CHECK (char_length(trim(patient_reference)) >= 2),
  blood_group public.blood_group_type NOT NULL,
  component public.blood_component_type NOT NULL,
  units_required INTEGER NOT NULL CHECK (units_required > 0 AND units_required <= 100),
  units_fulfilled INTEGER NOT NULL DEFAULT 0 CHECK (units_fulfilled >= 0),
  required_at TIMESTAMPTZ NOT NULL,
  -- Always computed server-side by trigger from required_at vs now()
  urgency public.urgency_level NOT NULL DEFAULT 'routine',
  status public.request_status NOT NULL DEFAULT 'open',
  clinical_notes TEXT,

  -- Standardized Location Support (defaults to hospital location if not overridden)
  country TEXT NOT NULL DEFAULT 'India',
  state TEXT NOT NULL CHECK (char_length(trim(state)) >= 2),
  district TEXT NOT NULL CHECK (char_length(trim(district)) >= 2),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  pin_code TEXT NOT NULL CHECK (char_length(trim(pin_code)) >= 4),
  complete_address TEXT NOT NULL CHECK (char_length(trim(complete_address)) >= 5),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),

  fulfilled_at TIMESTAMPTZ,
  fulfilled_by_institution_type public.institution_type,
  fulfilled_by_institution_id UUID,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_requests_fulfilled_lte_required CHECK (units_fulfilled <= units_required),
  CONSTRAINT chk_requests_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  )
);

CREATE INDEX idx_blood_requests_hospital ON public.blood_requests (hospital_id, status, required_at);
CREATE INDEX idx_blood_requests_matching ON public.blood_requests (blood_group, component, status, urgency);
CREATE INDEX idx_blood_requests_required_at ON public.blood_requests (required_at)
  WHERE status NOT IN ('fulfilled', 'cancelled', 'expired');

-- ----------------------------------------------------------------------------
-- 7. request_matches (Level 1: Verified Blood Banks, Level 2: Authorized Hospitals/Centres)
-- ----------------------------------------------------------------------------
CREATE TABLE public.request_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.blood_requests(id) ON DELETE CASCADE,
  match_level public.match_level_type NOT NULL,
  target_type public.institution_type NOT NULL,
  target_blood_bank_id UUID REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  target_hospital_id UUID REFERENCES public.hospitals(id) ON DELETE CASCADE,
  matched_units_available INTEGER NOT NULL DEFAULT 0 CHECK (matched_units_available >= 0),
  distance_km NUMERIC(8,2) CHECK (distance_km IS NULL OR distance_km >= 0),
  inventory_last_updated_at TIMESTAMPTZ,
  status public.match_status NOT NULL DEFAULT 'suggested',
  inquiry_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Enforce strict polymorphic target integrity
  CONSTRAINT chk_match_target_integrity CHECK (
    (target_type = 'blood_bank' AND target_blood_bank_id IS NOT NULL AND target_hospital_id IS NULL)
    OR
    (target_type = 'hospital' AND target_hospital_id IS NOT NULL AND target_blood_bank_id IS NULL)
  ),
  -- Enforce Level 1 = Blood Bank only, Level 2 = Hospital/Authorized Centre only
  CONSTRAINT chk_match_level_target CHECK (
    (match_level = 'level_1' AND target_type = 'blood_bank')
    OR
    (match_level = 'level_2' AND target_type = 'hospital')
  )
);

CREATE UNIQUE INDEX uq_request_matches_bank ON public.request_matches (request_id, target_blood_bank_id)
  WHERE target_blood_bank_id IS NOT NULL;
CREATE UNIQUE INDEX uq_request_matches_hospital ON public.request_matches (request_id, target_hospital_id)
  WHERE target_hospital_id IS NOT NULL;
CREATE INDEX idx_request_matches_request ON public.request_matches (request_id, match_level, status);
CREATE INDEX idx_request_matches_blood_bank ON public.request_matches (target_blood_bank_id, status)
  WHERE target_blood_bank_id IS NOT NULL;
CREATE INDEX idx_request_matches_hospital ON public.request_matches (target_hospital_id, status)
  WHERE target_hospital_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 8. request_responses
-- ----------------------------------------------------------------------------
CREATE TABLE public.request_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.request_matches(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES public.blood_requests(id) ON DELETE CASCADE,
  responder_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  responder_type public.institution_type NOT NULL,
  decision public.response_decision NOT NULL,
  offered_units INTEGER NOT NULL DEFAULT 0 CHECK (offered_units >= 0),
  notes TEXT,
  responded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_request_responses_match ON public.request_responses (match_id, created_at DESC);
CREATE INDEX idx_request_responses_request ON public.request_responses (request_id, created_at DESC);
CREATE INDEX idx_request_responses_responder ON public.request_responses (responder_profile_id);

-- ----------------------------------------------------------------------------
-- 9. donor_appointments
-- ----------------------------------------------------------------------------
CREATE TABLE public.donor_appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  blood_bank_id UUID NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  blood_request_id UUID REFERENCES public.blood_requests(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status public.appointment_status NOT NULL DEFAULT 'requested',
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  units_donated INTEGER DEFAULT 1 CHECK (units_donated IS NULL OR (units_donated >= 1 AND units_donated <= 2)),
  donor_notes TEXT,
  bank_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_donor_appointments_donor ON public.donor_appointments (donor_id, scheduled_at DESC);
CREATE INDEX idx_donor_appointments_bank ON public.donor_appointments (blood_bank_id, status, scheduled_at);
CREATE INDEX idx_donor_appointments_request ON public.donor_appointments (blood_request_id)
  WHERE blood_request_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 10. notifications
-- ----------------------------------------------------------------------------
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  message TEXT NOT NULL CHECK (char_length(trim(message)) >= 1),
  related_entity_type TEXT,
  related_entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_recipient_unread ON public.notifications (recipient_profile_id, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 11. audit_logs (Append-only security & compliance log)
-- ----------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role public.user_role,
  action TEXT NOT NULL CHECK (char_length(trim(action)) >= 2),
  entity_type TEXT NOT NULL CHECK (char_length(trim(entity_type)) >= 2),
  entity_id UUID,
  old_data JSONB,
  new_data JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_actor ON public.audit_logs (actor_profile_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_action ON public.audit_logs (action, created_at DESC);
