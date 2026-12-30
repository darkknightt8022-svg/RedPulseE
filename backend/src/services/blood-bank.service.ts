import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import type { AppointmentStatus, ResponseDecision } from '../types/domain.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';
import {
  bloodBankRegistrationSchema,
  createBloodInventorySchema,
  requestResponseSchema,
} from '../validation/schemas.js';
import { z } from 'zod';

type BloodBankRow = Database['public']['Tables']['blood_banks']['Row'];
type InventoryRow = Database['public']['Tables']['blood_inventory']['Row'];
type InventoryUpdate = Database['public']['Tables']['blood_inventory']['Update'];
type RequestMatchRow = Database['public']['Tables']['request_matches']['Row'];
type RequestResponseRow = Database['public']['Tables']['request_responses']['Row'];
type AppointmentRow = Database['public']['Tables']['donor_appointments']['Row'];

export type BloodBankRegistrationInput = z.infer<typeof bloodBankRegistrationSchema>;
export type CreateBloodInventoryInput = z.infer<typeof createBloodInventorySchema>;
export type SubmitRequestResponseInput = z.infer<typeof requestResponseSchema>;

export class BloodBankService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  async registerBloodBank(input: BloodBankRegistrationInput): Promise<BloodBankRow> {
    const parsed = bloodBankRegistrationSchema.parse(input);
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('blood_banks')
      .insert({
        profile_id: user.id,
        ...parsed,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Register blood bank');
  }

  async getOwnBloodBank(): Promise<BloodBankRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('blood_banks')
      .select('*')
      .eq('profile_id', user.id)
      .single();

    return assertSupabaseSuccess(result, 'Fetch blood bank profile');
  }

  async listInventory(bloodBankId: string): Promise<InventoryRow[]> {
    const result = await this.client
      .from('blood_inventory')
      .select('*')
      .eq('blood_bank_id', bloodBankId)
      .order('expiry_date', { ascending: true });

    return assertSupabaseSuccess(result, 'List blood bank inventory');
  }

  async addInventoryBatch(
    bloodBankId: string,
    input: CreateBloodInventoryInput
  ): Promise<InventoryRow> {
    const parsed = createBloodInventorySchema.parse(input);

    const result = await this.client
      .from('blood_inventory')
      .insert({
        blood_bank_id: bloodBankId,
        ...parsed,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Add blood inventory batch');
  }

  async updateInventoryBatch(
    inventoryId: string,
    updates: Pick<
      InventoryUpdate,
      'total_units' | 'reserved_units' | 'expiry_date' | 'storage_location' | 'status'
    >
  ): Promise<InventoryRow> {
    const result = await this.client
      .from('blood_inventory')
      .update(updates)
      .eq('id', inventoryId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Update blood inventory batch');
  }

  async removeInventoryBatch(inventoryId: string): Promise<void> {
    const { error } = await this.client
      .from('blood_inventory')
      .delete()
      .eq('id', inventoryId);

    if (error) {
      throw new RedPulseError(`Remove inventory batch failed: ${error.message}`, error.code, error);
    }
  }

  async listIncomingMatches(bloodBankId: string): Promise<RequestMatchRow[]> {
    const result = await this.client
      .from('request_matches')
      .select('*')
      .eq('target_blood_bank_id', bloodBankId)
      .order('created_at', { ascending: false });

    return assertSupabaseSuccess(result, 'List incoming blood bank matches');
  }

  async respondToMatch(input: SubmitRequestResponseInput): Promise<RequestResponseRow> {
    const parsed = requestResponseSchema.parse(input);
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const matchStatusMap: Record<ResponseDecision, RequestMatchRow['status']> = {
      accepted: 'accepted',
      partial_offer: 'accepted',
      rejected: 'rejected',
      stock_confirmed: 'confirmed',
      fulfilment_confirmed: 'confirmed',
    };

    const matchUpdate = await this.client
      .from('request_matches')
      .update({ status: matchStatusMap[parsed.decision] })
      .eq('id', parsed.match_id)
      .select('*')
      .single();

    assertSupabaseSuccess(matchUpdate, 'Update match status');

    const responseResult = await this.client
      .from('request_responses')
      .insert({
        match_id: parsed.match_id,
        request_id: parsed.request_id,
        responder_profile_id: user.id,
        responder_type: 'blood_bank',
        decision: parsed.decision,
        offered_units: parsed.offered_units,
        notes: parsed.notes ?? null,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(responseResult, 'Submit blood bank response');
  }

  async updateAppointmentStatus(
    appointmentId: string,
    status: Extract<AppointmentStatus, 'approved' | 'rejected' | 'completed' | 'no_show'>,
    bankNotes?: string
  ): Promise<AppointmentRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const payload: Database['public']['Tables']['donor_appointments']['Update'] = {
      status,
      bank_notes: bankNotes ?? null,
    };

    if (status === 'approved') {
      payload.approved_by = user.id;
      payload.approved_at = new Date().toISOString();
    } else if (status === 'completed') {
      payload.completed_at = new Date().toISOString();
    }

    const result = await this.client
      .from('donor_appointments')
      .update(payload)
      .eq('id', appointmentId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Update donor appointment status');
  }
}
