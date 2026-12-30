import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import type { PublicSignupRole } from '../types/domain.types.js';
import { assertSupabaseSuccess, RedPulseError } from '../utils/errors.js';
import { signUpSchema } from '../validation/schemas.js';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: PublicSignupRole;
}

export class AuthService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  /**
   * Registers a new user via Supabase Auth.
   * Admin role is strictly forbidden in public signup.
   */
  async signUp(input: SignUpInput) {
    const parsed = signUpSchema.parse(input);

    const { data, error } = await this.client.auth.signUp({
      email: parsed.email,
      password: parsed.password,
      options: {
        data: {
          full_name: parsed.fullName,
          phone: parsed.phone ?? null,
          role: parsed.role,
        },
      },
    });

    if (error) {
      throw new RedPulseError(`Sign up failed: ${error.message}`, error.code ?? 'AUTH_ERROR', error);
    }
    return data;
  }

  async signInWithPassword(email: string, password: string) {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) {
      throw new RedPulseError(`Sign in failed: ${error.message}`, error.code ?? 'AUTH_ERROR', error);
    }
    return data;
  }

  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) {
      throw new RedPulseError(`Sign out failed: ${error.message}`, error.code ?? 'AUTH_ERROR', error);
    }
  }

  async getCurrentProfile(): Promise<ProfileRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    return assertSupabaseSuccess(result, 'Fetch current profile');
  }

  async updateOwnProfile(updates: Pick<ProfileUpdate, 'full_name' | 'phone' | 'avatar_url'>): Promise<ProfileRow> {
    const {
      data: { user },
      error: authError,
    } = await this.client.auth.getUser();
    if (authError || !user) {
      throw new RedPulseError('Not authenticated', 'UNAUTHORIZED', authError);
    }

    const result = await this.client
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Update profile');
  }
}
