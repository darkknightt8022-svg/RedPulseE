export class RedPulseError extends Error {
  public readonly code: string;
  public readonly cause?: unknown;

  constructor(message: string, code = 'REDPULSE_ERROR', cause?: unknown) {
    super(message);
    this.name = 'RedPulseError';
    this.code = code;
    this.cause = cause;
  }
}

export function assertSupabaseSuccess<T>(
  result: { data: T | null; error: { message: string; code?: string } | null },
  context: string
): T {
  if (result.error) {
    throw new RedPulseError(
      `${context}: ${result.error.message}`,
      result.error.code ?? 'SUPABASE_ERROR',
      result.error
    );
  }
  if (result.data === null) {
    throw new RedPulseError(`${context}: No data returned`, 'NOT_FOUND');
  }
  return result.data;
}
