import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';
import { donorAppointmentSchema, donorRegistrationSchema } from '../validation/schemas.js';
import { z } from 'zod';

type DonorRow = Database['public']['Tables']['donors']['Row'];
type DonorUpdate = Database['public']['Tables']['donors']['Update'];
type AppointmentRow = Database['public']['Tables']['donor_appointments']['Row'];

export type DonorRegistrationInput = z.infer<typeof donorRegistrationSchema>;
export type BookAppointmentInput = z.infer<typeof donorAppointmentSchema>;

export class DonorService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  async registerDonor(input: DonorRegistrationInput): Promise<DonorRow> {
    const parsed = donorRegistrationSchema.parse(input);
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('donors')
      .insert({
        profile_id: user.id,
        ...parsed,
        consent_updated_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Register donor');
  }

  async getOwnDonorProfile(): Promise<DonorRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('donors')
      .select('*')
      .eq('profile_id', user.id)
      .single();

    return assertSupabaseSuccess(result, 'Fetch donor profile');
  }

  async updateAvailabilityAndConsent(
    donorId: string,
    updates: Pick<
      DonorUpdate,
      | 'is_available'
      | 'share_contact_consent'
      | 'share_live_location_consent'
      | 'latitude'
      | 'longitude'
    >
  ): Promise<DonorRow> {
    const payload: DonorUpdate = {
      ...updates,
      consent_updated_at: new Date().toISOString(),
    };

    // Live location must never be stored/shared without explicit consent
    if (updates.share_live_location_consent === false) {
      payload.latitude = null;
      payload.longitude = null;
    }

    const result = await this.client
      .from('donors')
      .update(payload)
      .eq('id', donorId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Update donor availability and consent');
  }

  async bookAppointment(donorId: string, input: BookAppointmentInput): Promise<AppointmentRow> {
    const parsed = donorAppointmentSchema.parse(input);

    const result = await this.client
      .from('donor_appointments')
      .insert({
        donor_id: donorId,
        blood_bank_id: parsed.blood_bank_id,
        blood_request_id: parsed.blood_request_id ?? null,
        scheduled_at: parsed.scheduled_at,
        donor_notes: parsed.donor_notes ?? null,
      })
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Book donor appointment');
  }

  async listDonationHistory(donorId: string): Promise<AppointmentRow[]> {
    const result = await this.client
      .from('donor_appointments')
      .select('*')
      .eq('donor_id', donorId)
      .order('scheduled_at', { ascending: false });

    return assertSupabaseSuccess(result, 'List donor appointment history');
  }

  async cancelAppointment(appointmentId: string): Promise<AppointmentRow> {
    const result = await this.client
      .from('donor_appointments')
      .update({ status: 'cancelled' })
      .eq('id', appointmentId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Cancel donor appointment');
  }
}
