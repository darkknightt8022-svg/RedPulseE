import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import type { VerificationStatus } from '../types/domain.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';

type HospitalRow = Database['public']['Tables']['hospitals']['Row'];
type BloodBankRow = Database['public']['Tables']['blood_banks']['Row'];
type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];

export class AdminService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  async verifyHospital(
    hospitalId: string,
    status: VerificationStatus,
    options?: { notes?: string; canCoordinateLevel2?: boolean }
  ): Promise<HospitalRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('hospitals')
      .update({
        verification_status: status,
        verified_at: status === 'verified' ? new Date().toISOString() : null,
        verified_by: user.id,
        verification_notes: options?.notes ?? null,
        ...(options?.canCoordinateLevel2 !== undefined
          ? { can_coordinate_level2: options.canCoordinateLevel2 }
          : {}),
      })
      .eq('id', hospitalId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Verify hospital');
  }

  async verifyBloodBank(
    bloodBankId: string,
    status: VerificationStatus,
    notes?: string
  ): Promise<BloodBankRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('blood_banks')
      .update({
        verification_status: status,
        verified_at: status === 'verified' ? new Date().toISOString() : null,
        verified_by: user.id,
        verification_notes: notes ?? null,
      })
      .eq('id', bloodBankId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Verify blood bank');
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRow[]> {
    const result = await this.client
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    return assertSupabaseSuccess(result, 'List audit logs');
  }
}
