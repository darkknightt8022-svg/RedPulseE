import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import type { InstitutionType } from '../types/domain.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';
import {
  createBloodRequestSchema,
  hospitalRegistrationSchema,
} from '../validation/schemas.js';
import { z } from 'zod';

type HospitalRow = Database['public']['Tables']['hospitals']['Row'];
type HospitalUpdate = Database['public']['Tables']['hospitals']['Update'];
type BloodRequestRow = Database['public']['Tables']['blood_requests']['Row'];

export type HospitalRegistrationInput = z.infer<typeof hospitalRegistrationSchema>;
export type CreateBloodRequestInput = z.infer<typeof createBloodRequestSchema>;

export class HospitalService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  async registerHospital(input: HospitalRegistrationInput): Promise<HospitalRow> {
    const parsed = hospitalRegistrationSchema.parse(input);
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('hospitals')
      .insert({
        profile_id: user.id,
        ...parsed,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Register hospital');
  }

  async getOwnHospital(): Promise<HospitalRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('hospitals')
      .select('*')
      .eq('profile_id', user.id)
      .single();

    return assertSupabaseSuccess(result, 'Fetch hospital profile');
  }

  async updateHospitalProfile(
    hospitalId: string,
    updates: Omit<
      HospitalUpdate,
      'id' | 'profile_id' | 'verification_status' | 'verified_at' | 'verified_by'
    >
  ): Promise<HospitalRow> {
    const result = await this.client
      .from('hospitals')
      .update(updates)
      .eq('id', hospitalId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Update hospital profile');
  }

  /**
   * Submits a new blood request. Urgency is automatically calculated server-side
   * from `required_at` by the PostgreSQL trigger.
   */
  async createBloodRequest(
    hospitalId: string,
    input: CreateBloodRequestInput
  ): Promise<BloodRequestRow> {
    const parsed = createBloodRequestSchema.parse(input);

    const result = await this.client
      .from('blood_requests')
      .insert({
        hospital_id: hospitalId,
        ...parsed,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Create blood request');
  }

  async listHospitalRequests(hospitalId: string): Promise<BloodRequestRow[]> {
    const result = await this.client
      .from('blood_requests')
      .select('*')
      .eq('hospital_id', hospitalId)
      .order('required_at', { ascending: true });

    return assertSupabaseSuccess(result, 'List hospital blood requests');
  }

  async confirmFulfilment(
    requestId: string,
    fulfilledUnits: number,
    fulfilledByType: InstitutionType,
    fulfilledById: string
  ): Promise<BloodRequestRow> {
    const result = await this.client
      .from('blood_requests')
      .update({
        units_fulfilled: fulfilledUnits,
        status: 'fulfilled',
        fulfilled_at: new Date().toISOString(),
        fulfilled_by_institution_type: fulfilledByType,
        fulfilled_by_institution_id: fulfilledById,
      })
      .eq('id', requestId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Confirm request fulfilment');
  }

  async cancelRequest(requestId: string): Promise<BloodRequestRow> {
    const result = await this.client
      .from('blood_requests')
      .update({ status: 'cancelled' })
      .eq('id', requestId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Cancel blood request');
  }
}
