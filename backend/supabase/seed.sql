-- ============================================================================
-- DEMO SEED DATA FOR LOCAL TESTING ONLY
-- WARNING: This file contains fictional demo data for testing REDPULSE locally.
-- Do NOT use these demo accounts or placeholder credentials in production.
-- ============================================================================

BEGIN;

-- Fixed deterministic UUIDs for demo testing
-- Admin:      00000000-0000-4000-8000-000000000001
-- Hospital 1: 00000000-0000-4000-8000-000000000002 (Verified General Hospital)
-- Hospital 2: 00000000-0000-4000-8000-000000000003 (Verified Authorized Blood Centre - Level 2 eligible)
-- BloodBank1: 00000000-0000-4000-8000-000000000004 (Verified Regional Blood Bank)
-- BloodBank2: 00000000-0000-4000-8000-000000000005 (Verified Standalone Blood Bank)
-- Donor 1:    00000000-0000-4000-8000-000000000006
-- Donor 2:    00000000-0000-4000-8000-000000000007

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'admin.demo@redpulse.local',
    crypt('DemoAdminPass123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Demo System Admin","role":"donor"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'citycare.hospital@redpulse.local',
    crypt('DemoHospital123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"CityCare Medical Center","role":"hospital","phone":"+91-9811000002"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'apex.centre@redpulse.local',
    crypt('DemoHospital123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Apex Authorized Blood Centre","role":"hospital","phone":"+91-9811000003"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000004',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'lifeline.bank@redpulse.local',
    crypt('DemoBank123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"LifeLine Regional Blood Bank","role":"blood_bank","phone":"+91-9811000004"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000005',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'metro.bank@redpulse.local',
    crypt('DemoBank123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Metro Central Blood Bank","role":"blood_bank","phone":"+91-9811000005"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000006',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'donor.arjun@redpulse.local',
    crypt('DemoDonor123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Arjun Mehta (Demo Donor)","role":"donor","phone":"+91-9811000006"}',
    now(), now()
  ),
  (
    '00000000-0000-4000-8000-000000000007',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'donor.priya@redpulse.local',
    crypt('DemoDonor123!', gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Priya Sharma (Demo Donor)","role":"donor","phone":"+91-9811000007"}',
    now(), now()
  )
ON CONFLICT (id) DO NOTHING;

-- Promote Demo Admin securely via privileged SQL (never possible via public signup)
UPDATE public.profiles
SET role = 'admin'
WHERE id = '00000000-0000-4000-8000-000000000001';

-- Demo Hospitals
INSERT INTO public.hospitals (
  id, profile_id, name, registration_number, license_number,
  facility_type, can_coordinate_level2, verification_status,
  verified_at, verified_by, contact_email, contact_phone, emergency_phone,
  country, state, district, city, pin_code, complete_address, latitude, longitude
)
VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'CityCare Medical Center (Demo)',
    'DEMO-HOSP-001',
    'LIC-MH-2026-001',
    'hospital',
    false,
    'verified',
    now(),
    '00000000-0000-4000-8000-000000000001',
    'citycare.hospital@redpulse.local',
    '+91-9811000002',
    '+91-9811000992',
    'India', 'Maharashtra', 'Mumbai Suburban', 'Mumbai', '400053',
    '120 Link Road, Andheri West, Mumbai',
    19.1363, 72.8277
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003',
    'Apex Authorized Blood Centre (Demo)',
    'DEMO-HOSP-002',
    'LIC-MH-2026-002',
    'authorized_blood_centre',
    true,
    'verified',
    now(),
    '00000000-0000-4000-8000-000000000001',
    'apex.centre@redpulse.local',
    '+91-9811000003',
    '+91-9811000993',
    'India', 'Maharashtra', 'Mumbai City', 'Mumbai', '400012',
    '45 Dr. Ambedkar Road, Parel, Mumbai',
    19.0022, 72.8416
  )
ON CONFLICT (id) DO NOTHING;

-- Demo Blood Banks
INSERT INTO public.blood_banks (
  id, profile_id, name, license_number, registration_number,
  category, verification_status, verified_at, verified_by,
  contact_email, contact_phone, emergency_phone, operating_hours, is_24x7,
  country, state, district, city, pin_code, complete_address, latitude, longitude
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000004',
    'LifeLine Regional Blood Bank (Demo)',
    'DEMO-BB-LIC-001',
    'DEMO-BB-REG-001',
    'regional_hub',
    'verified',
    now(),
    '00000000-0000-4000-8000-000000000001',
    'lifeline.bank@redpulse.local',
    '+91-9811000004',
    '+91-9811000994',
    '24x7', true,
    'India', 'Maharashtra', 'Mumbai Suburban', 'Mumbai', '400050',
    '88 Hill Road, Bandra West, Mumbai',
    19.0596, 72.8295
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000005',
    'Metro Central Blood Bank (Demo)',
    'DEMO-BB-LIC-002',
    'DEMO-BB-REG-002',
    'standalone',
    'verified',
    now(),
    '00000000-0000-4000-8000-000000000001',
    'metro.bank@redpulse.local',
    '+91-9811000005',
    '+91-9811000995',
    '08:00 - 22:00', false,
    'India', 'Maharashtra', 'Mumbai City', 'Mumbai', '400001',
    '14 Mint Road, Fort, Mumbai',
    18.9322, 72.8347
  )
ON CONFLICT (id) DO NOTHING;

-- Demo Donors
INSERT INTO public.donors (
  id, profile_id, blood_group, date_of_birth, gender, weight_kg,
  is_available, total_donations,
  country, state, district, city, pin_code, complete_address, latitude, longitude,
  share_contact_consent, share_live_location_consent, consent_updated_at
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000006',
    'O-', '1994-05-14', 'male', 72.5,
    true, 4,
    'India', 'Maharashtra', 'Mumbai Suburban', 'Mumbai', '400053',
    '22 Versova Road, Andheri West, Mumbai',
    19.1310, 72.8150,
    true, false, now()
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000007',
    'A+', '1997-11-22', 'female', 58.0,
    true, 2,
    'India', 'Maharashtra', 'Mumbai City', 'Mumbai', '400014',
    '9 Dadar TT Circle, Dadar, Mumbai',
    19.0178, 72.8478,
    false, false, now()
  )
ON CONFLICT (id) DO NOTHING;

-- Demo Blood Inventory (Includes active, low-stock, reserved, and expired batches)
INSERT INTO public.blood_inventory (
  blood_bank_id, blood_group, component, total_units, reserved_units,
  expiry_date, batch_number, storage_location, status
)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'O-', 'packed_rbc', 12, 2, CURRENT_DATE + 25, 'DEMO-B-001', 'Fridge A-1', 'available'),
  ('20000000-0000-4000-8000-000000000001', 'A+', 'whole_blood', 4, 1, CURRENT_DATE + 18, 'DEMO-B-002', 'Fridge A-2', 'low_stock'),
  ('20000000-0000-4000-8000-000000000001', 'B+', 'platelets', 5, 5, CURRENT_DATE + 3, 'DEMO-B-003', 'Agitator P-1', 'reserved'),
  ('20000000-0000-4000-8000-000000000001', 'O+', 'packed_rbc', 6, 0, CURRENT_DATE - 2, 'DEMO-B-004', 'Quarantine Q-1', 'expired'),
  ('20000000-0000-4000-8000-000000000002', 'O-', 'packed_rbc', 6, 0, CURRENT_DATE + 20, 'DEMO-B-005', 'Fridge M-1', 'available'),
  ('20000000-0000-4000-8000-000000000002', 'AB+', 'fresh_frozen_plasma', 15, 3, CURRENT_DATE + 180, 'DEMO-B-006', 'Freezer F-1', 'available')
ON CONFLICT (blood_bank_id, batch_number, blood_group, component) DO NOTHING;

-- Demo Blood Requests (Urgency will be auto-computed server-side by trigger)
INSERT INTO public.blood_requests (
  id, hospital_id, patient_reference, blood_group, component,
  units_required, required_at, status, clinical_notes,
  country, state, district, city, pin_code, complete_address, latitude, longitude
)
VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'DEMO-PAT-101',
    'O-', 'packed_rbc',
    3, now() + INTERVAL '3 hours', 'matching_level_1',
    'Demo emergency trauma surgery requirement',
    'India', 'Maharashtra', 'Mumbai Suburban', 'Mumbai', '400053',
    '120 Link Road, Andheri West, Mumbai', 19.1363, 72.8277
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'DEMO-PAT-102',
    'AB+', 'fresh_frozen_plasma',
    4, now() + INTERVAL '14 hours', 'open',
    'Demo scheduled surgical backup',
    'India', 'Maharashtra', 'Mumbai Suburban', 'Mumbai', '400053',
    '120 Link Road, Andheri West, Mumbai', 19.1363, 72.8277
  )
ON CONFLICT (id) DO NOTHING;

-- Demo Donor Appointment
INSERT INTO public.donor_appointments (
  id, donor_id, blood_bank_id, scheduled_at, status, donor_notes
)
VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    now() + INTERVAL '2 days',
    'requested',
    'Demo voluntary O- donation appointment'
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
