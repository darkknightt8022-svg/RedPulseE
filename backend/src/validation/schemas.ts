import { z } from 'zod';

export const publicSignupRoleSchema = z.enum(['hospital', 'blood_bank', 'donor']);

export const bloodGroupSchema = z.enum([
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
]);

export const bloodComponentSchema = z.enum([
  'whole_blood',
  'packed_rbc',
  'fresh_frozen_plasma',
  'platelets',
  'cryoprecipitate',
  'single_donor_platelets',
]);

export const locationSchema = z
  .object({
    country: z.string().trim().min(2).default('India'),
    state: z.string().trim().min(2),
    district: z.string().trim().min(2),
    city: z.string().trim().min(2),
    pin_code: z.string().trim().min(4).max(12),
    complete_address: z.string().trim().min(5),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .refine(
    (loc) =>
      (loc.latitude == null && loc.longitude == null) ||
      (loc.latitude != null && loc.longitude != null),
    { message: 'Latitude and longitude must both be provided or both omitted.' }
  );

export const signUpSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20).optional(),
  // Admin role is strictly excluded from public registration
  role: publicSignupRoleSchema,
});

export const hospitalRegistrationSchema = locationSchema.and(
  z.object({
    name: z.string().trim().min(2).max(160),
    registration_number: z.string().trim().min(3).max(80),
    license_number: z.string().trim().min(3).max(80).optional(),
    facility_type: z
      .enum(['hospital', 'authorized_blood_centre', 'approved_storage_facility'])
      .default('hospital'),
    contact_email: z.string().trim().email(),
    contact_phone: z.string().trim().min(7).max(20),
    emergency_phone: z.string().trim().min(7).max(20).optional(),
    verification_document_path: z.string().trim().min(3).optional(),
  })
);

export const bloodBankRegistrationSchema = locationSchema.and(
  z.object({
    name: z.string().trim().min(2).max(160),
    license_number: z.string().trim().min(3).max(80),
    registration_number: z.string().trim().min(3).max(80).optional(),
    category: z.enum(['standalone', 'hospital_attached', 'regional_hub']).default('standalone'),
    contact_email: z.string().trim().email(),
    contact_phone: z.string().trim().min(7).max(20),
    emergency_phone: z.string().trim().min(7).max(20).optional(),
    operating_hours: z.string().trim().max(100).optional(),
    is_24x7: z.boolean().default(false),
    verification_document_path: z.string().trim().min(3).optional(),
  })
);

export const donorRegistrationSchema = locationSchema.and(
  z.object({
    blood_group: bloodGroupSchema,
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
    weight_kg: z.number().min(45).max(250).optional(),
    is_available: z.boolean().default(true),
    share_contact_consent: z.boolean().default(false),
    share_live_location_consent: z.boolean().default(false),
  })
);

export const createBloodInventorySchema = z
  .object({
    blood_group: bloodGroupSchema,
    component: bloodComponentSchema,
    total_units: z.number().int().min(0).max(10000),
    reserved_units: z.number().int().min(0).max(10000).default(0),
    expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    batch_number: z.string().trim().min(2).max(80),
    storage_location: z.string().trim().max(120).optional(),
  })
  .refine((data) => data.reserved_units <= data.total_units, {
    message: 'Reserved units cannot exceed total units.',
  });

export const createBloodRequestSchema = locationSchema.and(
  z.object({
    patient_reference: z.string().trim().min(2).max(80),
    blood_group: bloodGroupSchema,
    component: bloodComponentSchema,
    units_required: z.number().int().min(1).max(100),
    required_at: z.string().datetime({ offset: true }),
    clinical_notes: z.string().trim().max(1000).optional(),
  })
);

export const requestResponseSchema = z.object({
  match_id: z.string().uuid(),
  request_id: z.string().uuid(),
  decision: z.enum([
    'accepted',
    'rejected',
    'partial_offer',
    'stock_confirmed',
    'fulfilment_confirmed',
  ]),
  offered_units: z.number().int().min(0).max(100).default(0),
  notes: z.string().trim().max(1000).optional(),
});

export const donorAppointmentSchema = z.object({
  blood_bank_id: z.string().uuid(),
  blood_request_id: z.string().uuid().optional(),
  scheduled_at: z.string().datetime({ offset: true }),
  donor_notes: z.string().trim().max(500).optional(),
});
