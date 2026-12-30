-- ============================================================================
-- Migration 000500: Geographic Distance, Level 1 & Level 2 Matching RPCs & Views
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Haversine Distance Helper (km)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.haversine_distance_km(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS NUMERIC(8,2)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_r CONSTANT DOUBLE PRECISION := 6371.0;
  v_dlat DOUBLE PRECISION;
  v_dlon DOUBLE PRECISION;
  v_a DOUBLE PRECISION;
  v_c DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN NULL;
  END IF;

  v_dlat := radians(lat2 - lat1);
  v_dlon := radians(lon2 - lon1);

  v_a := sin(v_dlat / 2)^2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(v_dlon / 2)^2;
  v_c := 2 * asin(LEAST(1.0, sqrt(v_a)));

  RETURN ROUND((v_r * v_c)::numeric, 2);
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Safe Public/Authenticated View of Available Blood Bank Stock
-- Never counts expired, reserved, quarantined, or discarded stock as available.
-- Uses security_invoker = true so RLS applies to callers.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.available_blood_stock_summary
WITH (security_invoker = true) AS
SELECT
  bb.id AS blood_bank_id,
  bb.name AS blood_bank_name,
  bb.category,
  bb.city,
  bb.district,
  bb.state,
  bb.pin_code,
  bb.latitude,
  bb.longitude,
  bb.is_24x7,
  bb.operating_hours,
  bi.blood_group,
  bi.component,
  SUM(bi.available_units)::INTEGER AS available_units,
  MIN(bi.expiry_date) AS nearest_expiry_date,
  MAX(bi.last_updated_at) AS last_updated_at
FROM public.blood_banks bb
JOIN public.blood_inventory bi ON bi.blood_bank_id = bb.id
WHERE bb.verification_status = 'verified'
  AND bi.status IN ('available', 'low_stock')
  AND bi.expiry_date >= CURRENT_DATE
  AND bi.available_units > 0
GROUP BY
  bb.id, bb.name, bb.category, bb.city, bb.district, bb.state,
  bb.pin_code, bb.latitude, bb.longitude, bb.is_24x7, bb.operating_hours,
  bi.blood_group, bi.component;

-- ----------------------------------------------------------------------------
-- 3. LEVEL 1 MATCHING: Verified Blood Banks with Matching Available Stock
-- Searches verified blood banks, filters out expired/reserved/unavailable stock,
-- ranks by geographic distance (or district/city match if coordinates missing).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_level_1_blood_bank_matches(
  p_request_id UUID,
  p_max_distance_km DOUBLE PRECISION DEFAULT 100.0
)
RETURNS TABLE (
  blood_bank_id UUID,
  blood_bank_name TEXT,
  category public.blood_bank_category,
  city TEXT,
  district TEXT,
  state TEXT,
  pin_code TEXT,
  contact_phone TEXT,
  emergency_phone TEXT,
  is_24x7 BOOLEAN,
  available_units INTEGER,
  nearest_expiry_date DATE,
  last_updated_at TIMESTAMPTZ,
  distance_km NUMERIC(8,2)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_req RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    br.*,
    h.profile_id AS hospital_profile_id,
    h.verification_status AS hospital_verification_status
  INTO v_req
  FROM public.blood_requests br
  JOIN public.hospitals h ON h.id = br.hospital_id
  WHERE br.id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Blood request not found';
  END IF;

  -- Only the owning verified hospital or an admin may run matching
  IF v_req.hospital_profile_id <> v_uid AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.role = 'admin' AND p.is_active = true
  ) THEN
    RAISE EXCEPTION 'Unauthorized to match this blood request';
  END IF;

  IF v_req.hospital_verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Hospital must be verified to search and match blood banks';
  END IF;

  RETURN QUERY
  SELECT
    bb.id AS blood_bank_id,
    bb.name AS blood_bank_name,
    bb.category,
    bb.city,
    bb.district,
    bb.state,
    bb.pin_code,
    bb.contact_phone,
    bb.emergency_phone,
    bb.is_24x7,
    SUM(bi.available_units)::INTEGER AS available_units,
    MIN(bi.expiry_date) AS nearest_expiry_date,
    MAX(bi.last_updated_at) AS last_updated_at,
    public.haversine_distance_km(v_req.latitude, v_req.longitude, bb.latitude, bb.longitude) AS distance_km
  FROM public.blood_banks bb
  JOIN public.blood_inventory bi ON bi.blood_bank_id = bb.id
  WHERE bb.verification_status = 'verified'
    AND bi.blood_group = v_req.blood_group
    AND bi.component = v_req.component
    AND bi.status IN ('available', 'low_stock')
    AND bi.expiry_date >= CURRENT_DATE
    AND bi.available_units > 0
  GROUP BY bb.id
  HAVING SUM(bi.available_units) > 0
     AND (
       v_req.latitude IS NULL
       OR bb.latitude IS NULL
       OR public.haversine_distance_km(v_req.latitude, v_req.longitude, bb.latitude, bb.longitude) <= p_max_distance_km
     )
  ORDER BY
    (SUM(bi.available_units) >= (v_req.units_required - v_req.units_fulfilled)) DESC,
    public.haversine_distance_km(v_req.latitude, v_req.longitude, bb.latitude, bb.longitude) ASC NULLS LAST,
    (bb.district = v_req.district) DESC,
    (bb.state = v_req.state) DESC,
    SUM(bi.available_units) DESC;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. LEVEL 2 MATCHING: Verified Hospitals & Authorized Blood Centres / Storage
-- Only used when no suitable Level 1 blood bank is available.
-- Never assumes ordinary hospital stock can automatically be transferred.
-- Strictly NO Level 3 escalation.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_level_2_coordination_matches(
  p_request_id UUID,
  p_max_distance_km DOUBLE PRECISION DEFAULT 150.0
)
RETURNS TABLE (
  hospital_id UUID,
  institution_name TEXT,
  facility_type public.hospital_facility_type,
  city TEXT,
  district TEXT,
  state TEXT,
  pin_code TEXT,
  contact_phone TEXT,
  emergency_phone TEXT,
  distance_km NUMERIC(8,2)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_req RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    br.*,
    h.profile_id AS hospital_profile_id,
    h.verification_status AS hospital_verification_status
  INTO v_req
  FROM public.blood_requests br
  JOIN public.hospitals h ON h.id = br.hospital_id
  WHERE br.id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Blood request not found';
  END IF;

  IF v_req.hospital_profile_id <> v_uid AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.role = 'admin' AND p.is_active = true
  ) THEN
    RAISE EXCEPTION 'Unauthorized to coordinate Level 2 matching for this request';
  END IF;

  IF v_req.hospital_verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Hospital must be verified to initiate Level 2 coordination';
  END IF;

  RETURN QUERY
  SELECT
    h.id AS hospital_id,
    h.name AS institution_name,
    h.facility_type,
    h.city,
    h.district,
    h.state,
    h.pin_code,
    h.contact_phone,
    h.emergency_phone,
    public.haversine_distance_km(v_req.latitude, v_req.longitude, h.latitude, h.longitude) AS distance_km
  FROM public.hospitals h
  WHERE h.id <> v_req.hospital_id
    AND h.verification_status = 'verified'
    AND (
      h.can_coordinate_level2 = true
      OR h.facility_type IN ('authorized_blood_centre', 'approved_storage_facility')
    )
    AND (
      v_req.latitude IS NULL
      OR h.latitude IS NULL
      OR public.haversine_distance_km(v_req.latitude, v_req.longitude, h.latitude, h.longitude) <= p_max_distance_km
    )
  ORDER BY
    (h.facility_type IN ('authorized_blood_centre', 'approved_storage_facility')) DESC,
    public.haversine_distance_km(v_req.latitude, v_req.longitude, h.latitude, h.longitude) ASC NULLS LAST,
    (h.district = v_req.district) DESC,
    (h.state = v_req.state) DESC;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Utility RPC: Refresh expired open blood requests
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_expired_blood_requests()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.blood_requests
  SET
    urgency = 'expired',
    status = 'expired'
  WHERE required_at <= now()
    AND status NOT IN ('fulfilled', 'cancelled', 'expired');

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;
