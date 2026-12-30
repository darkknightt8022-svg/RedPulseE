import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBloodInventorySchema,
  createBloodRequestSchema,
  locationSchema,
  signUpSchema,
} from '../src/validation/schemas.js';

describe('Validation Schemas', () => {
  it('rejects admin role in public signUpSchema', () => {
    const result = signUpSchema.safeParse({
      email: 'attacker@example.com',
      password: 'Password123!',
      fullName: 'Test User',
      role: 'admin',
    });
    assert.equal(result.success, false);
  });

  it('accepts hospital, blood_bank, and donor roles in signUpSchema', () => {
    for (const role of ['hospital', 'blood_bank', 'donor'] as const) {
      const result = signUpSchema.safeParse({
        email: `${role}@example.com`,
        password: 'Password123!',
        fullName: 'Valid User',
        role,
      });
      assert.equal(result.success, true);
    }
  });

  it('rejects inventory when reserved_units exceeds total_units', () => {
    const result = createBloodInventorySchema.safeParse({
      blood_group: 'O-',
      component: 'packed_rbc',
      total_units: 3,
      reserved_units: 5,
      expiry_date: '2027-01-15',
      batch_number: 'BATCH-001',
    });
    assert.equal(result.success, false);
  });

  it('rejects partial latitude/longitude pair', () => {
    const result = locationSchema.safeParse({
      country: 'India',
      state: 'Maharashtra',
      district: 'Mumbai Suburban',
      city: 'Mumbai',
      pin_code: '400053',
      complete_address: '120 Link Road, Andheri West',
      latitude: 19.1363,
    });
    assert.equal(result.success, false);
  });

  it('validates blood request input without trusting frontend urgency', () => {
    const result = createBloodRequestSchema.safeParse({
      patient_reference: 'PAT-2026-001',
      blood_group: 'A+',
      component: 'whole_blood',
      units_required: 2,
      required_at: '2026-12-30T10:00:00.000Z',
      country: 'India',
      state: 'Maharashtra',
      district: 'Mumbai City',
      city: 'Mumbai',
      pin_code: '400012',
      complete_address: '45 Dr. Ambedkar Road, Parel',
    });
    assert.equal(result.success, true);
  });
});
