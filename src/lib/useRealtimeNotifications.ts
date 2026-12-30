import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/database.types'

export function useRealtimeNotifications(profileId: string, role: UserRole | 'all') {
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    const channel = supabase
      .channel(`donor-notifications:${profileId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_profile_id=eq.${profileId}`,
        },
        (payload) => {
          const newNotif = payload.new as Database['public']['Tables']['notifications']['Row']
          setNotifications(prev => [newNotif, ...prev].slice(0, 50))
        }
      )
      .subscribe()

    return () => {
      supabase?.removeChannel(channel)
    }
  }, [profileId, supabase])

  useEffect(() => {
    if (!supabase) return
    supabase.from('notifications').select('*').eq('recipient_profile_id', profileId).order('created_at', { ascending: false }).then(({ data }) => {
      setNotifications(data ?? [])
      setLoading(false)
    })
  }, [profileId, supabase])

  return { notifications, loading }
}