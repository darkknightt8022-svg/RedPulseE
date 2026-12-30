import type { UrgencyLevel } from '../types/domain.types.js';

const HOURS_TO_MS = 60 * 60 * 1000;

/**
 * Computes urgency from a required date/time for UI preview/validation.
 * Note: The PostgreSQL trigger `trg_blood_requests_compute_urgency` is the
 * authoritative source of truth and always recalculates urgency server-side.
 *
 * - Routine: > 24 hours
 * - Urgent: 6–24 hours
 * - Emergency: 0–6 hours
 * - Expired: Required time has passed (<= 0)
 */
export function calculateUrgency(
  requiredAt: Date | string,
  now: Date = new Date()
): UrgencyLevel {
  const target = typeof requiredAt === 'string' ? new Date(requiredAt) : requiredAt;
  if (Number.isNaN(target.getTime())) {
    throw new Error('Invalid requiredAt timestamp');
  }

  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return 'expired';
  }
  if (diffMs <= 6 * HOURS_TO_MS) {
    return 'emergency';
  }
  if (diffMs <= 24 * HOURS_TO_MS) {
    return 'urgent';
  }
  return 'routine';
}
