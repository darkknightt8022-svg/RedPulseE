import type { RealtimeChannel } from '@supabase/supabase-js';
import type { RedPulseSupabaseClient } from '../config/supabase.js';
import type { Database } from '../types/database.types.js';
import { assertSupabaseSuccess } from '../utils/errors.js';

type NotificationRow = Database['public']['Tables']['notifications']['Row'];

export class NotificationService {
  constructor(private readonly client: RedPulseSupabaseClient) {}

  async listUnread(profileId: string): Promise<NotificationRow[]> {
    const result = await this.client
      .from('notifications')
      .select('*')
      .eq('recipient_profile_id', profileId)
      .eq('is_read', false)
      .order('created_at', { ascending: false });

    return assertSupabaseSuccess(result, 'List unread notifications');
  }

  async markAsRead(notificationId: string): Promise<NotificationRow> {
    const result = await this.client
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('id', notificationId)
      .select('*')
      .single();

    return assertSupabaseSuccess(result, 'Mark notification as read');
  }

  /**
   * Subscribes to real-time notifications for the signed-in user.
   */
  subscribeToNotifications(
    profileId: string,
    onNotification: (notification: NotificationRow) => void
  ): RealtimeChannel {
    return this.client
      .channel(`notifications:${profileId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_profile_id=eq.${profileId}`,
        },
        (payload) => {
          onNotification(payload.new as NotificationRow);
        }
      )
      .subscribe();
  }
}
