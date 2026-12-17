import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { clearBarCache } from '../lib/local-cache'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { UserRole } from '../types'

function extractRole(session: Session | null): UserRole | null {
  const role = session?.user?.app_metadata?.role
  return role === 'owner' || role === 'staff' ? role : null
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)

  useEffect(() => {
    if (!supabase) {
      return
    }

    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const role = extractRole(session)

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: new Error('Supabase no configurado') }
    }
    return supabase.auth.signInWithPassword({ email, password })
  }, [])

  const signOut = useCallback(async () => {
    clearBarCache()
    if (!supabase) return
    await supabase.auth.signOut()
  }, [])

  return {
    session,
    role,
    isAuthorized: Boolean(session && role),
    loading,
    signIn,
    signOut,
  }
}
