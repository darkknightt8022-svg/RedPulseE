import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';

type RequestMatchRow = Database['public']['Tables']['request_matches']['Row'];
type Level1MatchResult =
  Database['public']['Functions']['find_level_1_blood_bank_matches']['Returns'][number];
type Level2MatchResult =
  Database['public']['Functions']['find_level_2_coordination_matches']['Returns'][number];

export class MatchingService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  /**
   * LEVEL 1: Searches verified blood banks with matching non-expired available stock.
   */
  async findLevel1BloodBanks(
    requestId: string,
    maxDistanceKm = 100
  ): Promise<Level1MatchResult[]> {
    const result = await this.client.rpc('find_level_1_blood_bank_matches', {
      p_request_id: requestId,
      p_max_distance_km: maxDistanceKm,
    });

    return assertSupabaseSuccess(result, 'Find Level 1 blood bank matches');
  }

  /**
   * Sends a coordination inquiry to a verified Level 1 blood bank.
   */
  async sendLevel1Inquiry(
    requestId: string,
    match: Level1MatchResult,
    inquiryMessage?: string
  ): Promise<RequestMatchRow> {
    const result = await this.client
      .from('request_matches')
      .upsert(
        {
          request_id: requestId,
          match_level: 'level_1',
          target_type: 'blood_bank',
          target_blood_bank_id: match.blood_bank_id,
          matched_units_available: match.available_units,
          distance_km: match.distance_km,
          inventory_last_updated_at: match.last_updated_at,
          status: 'inquiry_sent',
          inquiry_message: inquiryMessage ?? null,
        },
        { onConflict: 'request_id,target_blood_bank_id' }
      )
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Send Level 1 blood bank inquiry');
  }

  /**
   * LEVEL 2: Only when no suitable Level 1 blood bank is available.
   * Searches verified hospitals & authorized blood centres/approved storage.
   * Strictly NO Level 3 escalation.
   */
  async findLevel2Institutions(
    requestId: string,
    maxDistanceKm = 150
  ): Promise<Level2MatchResult[]> {
    const result = await this.client.rpc('find_level_2_coordination_matches', {
      p_request_id: requestId,
      p_max_distance_km: maxDistanceKm,
    });

    return assertSupabaseSuccess(result, 'Find Level 2 coordination matches');
  }

  /**
   * Sends a Level 2 coordination inquiry to a verified hospital / authorized blood centre.
   */
  async sendLevel2Inquiry(
    requestId: string,
    match: Level2MatchResult,
    inquiryMessage?: string
  ): Promise<RequestMatchRow> {
    const result = await this.client
      .from('request_matches')
      .upsert(
        {
          request_id: requestId,
          match_level: 'level_2',
          target_type: 'hospital',
          target_hospital_id: match.hospital_id,
          matched_units_available: 0,
          distance_km: match.distance_km,
          status: 'inquiry_sent',
          inquiry_message: inquiryMessage ?? null,
        },
        { onConflict: 'request_id,target_hospital_id' }
      )
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Send Level 2 coordination inquiry');
  }

  async listMatchesForRequest(requestId: string): Promise<RequestMatchRow[]> {
    const result = await this.client
      .from('request_matches')
      .select('*')
      .eq('request_id', requestId)
      .order('distance_km', { ascending: true, nullsFirst: false });

    return assertSupabaseSuccess(result, 'List request matches');
  }

  async refreshExpiredRequests(): Promise<number> {
    const { data, error } = await this.client.rpc('refresh_expired_blood_requests');
    if (error) {
      throw new RedPulseError(`Refresh expired requests failed: ${error.message}`, error.code, error);
    }
    return data ?? 0;
  }
}
