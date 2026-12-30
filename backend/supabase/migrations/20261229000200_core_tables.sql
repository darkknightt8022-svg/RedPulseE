-- ============================================================================
-- Migration 000200: Core Identity, Institution, Donor & Inventory Tables
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'donor',
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL CHECK (position('@' IN email) > 1),
  phone TEXT CHECK (phone IS NULL OR char_length(trim(phone)) >= 7),
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_profiles_email_lower ON public.profiles (lower(email));
CREATE INDEX idx_profiles_role ON public.profiles (role);

-- ----------------------------------------------------------------------------
-- 2. hospitals
-- ----------------------------------------------------------------------------
CREATE TABLE public.hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  registration_number TEXT NOT NULL UNIQUE CHECK (char_length(trim(registration_number)) >= 3),
  license_number TEXT CHECK (license_number IS NULL OR char_length(trim(license_number)) >= 3),
  facility_type public.hospital_facility_type NOT NULL DEFAULT 'hospital',
  -- Level 2 coordination is only permitted for verified hospitals/authorized blood centres/approved storage
  can_coordinate_level2 BOOLEAN NOT NULL DEFAULT false,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verification_notes TEXT,
  verification_document_path TEXT,
  contact_email TEXT NOT NULL CHECK (position('@' IN contact_email) > 1),
  contact_phone TEXT NOT NULL CHECK (char_length(trim(contact_phone)) >= 7),
  emergency_phone TEXT,

  -- Standardized Location Support
  country TEXT NOT NULL DEFAULT 'India',
  state TEXT NOT NULL CHECK (char_length(trim(state)) >= 2),
  district TEXT NOT NULL CHECK (char_length(trim(district)) >= 2),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  pin_code TEXT NOT NULL CHECK (char_length(trim(pin_code)) >= 4),
  complete_address TEXT NOT NULL CHECK (char_length(trim(complete_address)) >= 5),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_hospitals_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  )
);

CREATE INDEX idx_hospitals_verification_status ON public.hospitals (verification_status);
CREATE INDEX idx_hospitals_location ON public.hospitals (state, district, city, pin_code);
CREATE INDEX idx_hospitals_level2_eligible ON public.hospitals (verification_status, can_coordinate_level2)
  WHERE verification_status = 'verified' AND can_coordinate_level2 = true;

-- ----------------------------------------------------------------------------
-- 3. blood_banks
-- ----------------------------------------------------------------------------
CREATE TABLE public.blood_banks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  license_number TEXT NOT NULL UNIQUE CHECK (char_length(trim(license_number)) >= 3),
  registration_number TEXT CHECK (registration_number IS NULL OR char_length(trim(registration_number)) >= 3),
  category public.blood_bank_category NOT NULL DEFAULT 'standalone',
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verification_notes TEXT,
  verification_document_path TEXT,
  contact_email TEXT NOT NULL CHECK (position('@' IN contact_email) > 1),
  contact_phone TEXT NOT NULL CHECK (char_length(trim(contact_phone)) >= 7),
  emergency_phone TEXT,
  operating_hours TEXT DEFAULT '09:00 - 18:00',
  is_24x7 BOOLEAN NOT NULL DEFAULT false,

  -- Standardized Location Support
  country TEXT NOT NULL DEFAULT 'India',
  state TEXT NOT NULL CHECK (char_length(trim(state)) >= 2),
  district TEXT NOT NULL CHECK (char_length(trim(district)) >= 2),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  pin_code TEXT NOT NULL CHECK (char_length(trim(pin_code)) >= 4),
  complete_address TEXT NOT NULL CHECK (char_length(trim(complete_address)) >= 5),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),

  last_inventory_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_blood_banks_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  )
);

CREATE INDEX idx_blood_banks_verification_status ON public.blood_banks (verification_status);
CREATE INDEX idx_blood_banks_location ON public.blood_banks (state, district, city, pin_code);
CREATE INDEX idx_blood_banks_verified_coords ON public.blood_banks (verification_status, latitude, longitude)
  WHERE verification_status = 'verified' AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. donors
-- ----------------------------------------------------------------------------
CREATE TABLE public.donors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  blood_group public.blood_group_type NOT NULL,
  date_of_birth DATE NOT NULL CHECK (date_of_birth <= (CURRENT_DATE - INTERVAL '18 years')),
  gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  weight_kg NUMERIC(5,2) CHECK (weight_kg IS NULL OR weight_kg >= 45.0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  last_donation_date DATE,
  next_eligible_date DATE,
  medical_eligibility_notes TEXT,
  total_donations INTEGER NOT NULL DEFAULT 0 CHECK (total_donations >= 0),

  -- Standardized Location Support
  country TEXT NOT NULL DEFAULT 'India',
  state TEXT NOT NULL CHECK (char_length(trim(state)) >= 2),
  district TEXT NOT NULL CHECK (char_length(trim(district)) >= 2),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  pin_code TEXT NOT NULL CHECK (char_length(trim(pin_code)) >= 4),
  complete_address TEXT NOT NULL CHECK (char_length(trim(complete_address)) >= 5),
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),

  -- Privacy & Explicit Consent Management
  share_contact_consent BOOLEAN NOT NULL DEFAULT false,
  share_live_location_consent BOOLEAN NOT NULL DEFAULT false,
  consent_updated_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_donors_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  )
);

CREATE INDEX idx_donors_blood_group_available ON public.donors (blood_group, is_available);
CREATE INDEX idx_donors_location ON public.donors (state, district, city, pin_code);

-- ----------------------------------------------------------------------------
-- 5. blood_inventory
-- ----------------------------------------------------------------------------
CREATE TABLE public.blood_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blood_bank_id UUID NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  blood_group public.blood_group_type NOT NULL,
  component public.blood_component_type NOT NULL,
  total_units INTEGER NOT NULL CHECK (total_units >= 0),
  reserved_units INTEGER NOT NULL DEFAULT 0 CHECK (reserved_units >= 0),
  available_units INTEGER GENERATED ALWAYS AS (GREATEST(total_units - reserved_units, 0)) STORED,
  expiry_date DATE NOT NULL,
  batch_number TEXT NOT NULL CHECK (char_length(trim(batch_number)) >= 2),
  storage_location TEXT,
  status public.inventory_status NOT NULL DEFAULT 'available',
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_inventory_reserved_lte_total CHECK (reserved_units <= total_units),
  CONSTRAINT uq_inventory_bank_batch_group_component UNIQUE (blood_bank_id, batch_number, blood_group, component)
);

CREATE INDEX idx_inventory_matching ON public.blood_inventory (blood_bank_id, blood_group, component, status, expiry_date);
CREATE INDEX idx_inventory_expiry ON public.blood_inventory (expiry_date) WHERE status IN ('available', 'low_stock', 'reserved');
