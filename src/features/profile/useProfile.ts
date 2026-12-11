import { useEffect, useState } from 'react'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'

export type Profile = Tables<'profiles'>

interface ProfileState {
  profile: Profile | null
  loading: boolean
  error: string | null
}

/**
 * Load the signed-in user's profile row.
 * Row Level Security guarantees this query can only ever return their own row.
 */
export function useProfile(userId: string | undefined): ProfileState {
  const [state, setState] = useState<ProfileState>({ profile: null, loading: true, error: null })

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return
        setState({
          profile: data,
          loading: false,
          error: error ? 'Could not load your profile.' : null,
        })
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  return state
}
