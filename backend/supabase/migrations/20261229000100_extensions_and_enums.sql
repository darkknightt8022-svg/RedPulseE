-- ============================================================================
-- Migration 000100: Extensions and Domain Enums
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- Ensure pgcrypto is available for cryptographic helpers if needed
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- User & Institution Enums
-- ----------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM (
  'hospital',
  'blood_bank',
  'donor',
  'admin'
);

CREATE TYPE public.verification_status AS ENUM (
  'pending',
  'verified',
  'rejected',
  'suspended'
);

CREATE TYPE public.hospital_facility_type AS ENUM (
  'hospital',
  'authorized_blood_centre',
  'approved_storage_facility'
);

CREATE TYPE public.blood_bank_category AS ENUM (
  'standalone',
  'hospital_attached',
  'regional_hub'
);

-- ----------------------------------------------------------------------------
-- Blood & Inventory Enums
-- ----------------------------------------------------------------------------
CREATE TYPE public.blood_group_type AS ENUM (
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-'
);

CREATE TYPE public.blood_component_type AS ENUM (
  'whole_blood',
  'packed_rbc',
  'fresh_frozen_plasma',
  'platelets',
  'cryoprecipitate',
  'single_donor_platelets'
);

CREATE TYPE public.inventory_status AS ENUM (
  'available',
  'low_stock',
  'reserved',
  'expired',
  'quarantined',
  'discarded'
);

-- ----------------------------------------------------------------------------
-- Request, Matching & Workflow Enums
-- ----------------------------------------------------------------------------
CREATE TYPE public.urgency_level AS ENUM (
  'routine',
  'urgent',
  'emergency',
  'expired'
);

CREATE TYPE public.request_status AS ENUM (
  'open',
  'matching_level_1',
  'matching_level_2',
  'partially_fulfilled',
  'fulfilled',
  'cancelled',
  'expired'
);

-- Strictly Level 1 and Level 2 only (Level 3 escalation is intentionally excluded)
CREATE TYPE public.match_level_type AS ENUM (
  'level_1',
  'level_2'
);

CREATE TYPE public.institution_type AS ENUM (
  'blood_bank',
  'hospital'
);

CREATE TYPE public.match_status AS ENUM (
  'suggested',
  'inquiry_sent',
  'accepted',
  'rejected',
  'confirmed',
  'cancelled',
  'expired'
);

CREATE TYPE public.response_decision AS ENUM (
  'accepted',
  'rejected',
  'partial_offer',
  'stock_confirmed',
  'fulfilment_confirmed'
);

CREATE TYPE public.appointment_status AS ENUM (
  'requested',
  'approved',
  'rejected',
  'completed',
  'cancelled',
  'no_show'
);

CREATE TYPE public.notification_type AS ENUM (
  'request_created',
  'inquiry_received',
  'response_received',
  'request_fulfilled',
  'appointment_requested',
  'appointment_approved',
  'appointment_rejected',
  'verification_updated',
  'low_stock_alert',
  'system'
);
