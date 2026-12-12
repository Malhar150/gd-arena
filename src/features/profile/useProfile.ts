import { useCallback, useEffect, useState } from 'react'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'

export type Profile = Tables<'profiles'>

/** Matches the check constraint on profiles.display_name in the database. */
export const MAX_NAME_LENGTH = 60

/** Returns a message explaining what is wrong with the name, or null if it is fine. */
export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed.length === 0) return 'Please enter your name.'
  if (trimmed.length > MAX_NAME_LENGTH) return `Please keep your name under ${MAX_NAME_LENGTH} characters.`
  return null
}

interface ProfileState {
  profile: Profile | null
  loading: boolean
  error: string | null
}

interface UseProfileResult extends ProfileState {
  /** Save a new display name. Throws an Error with a user-friendly message on failure. */
  updateDisplayName: (name: string) => Promise<void>
}

/**
 * Load (and edit) the signed-in user's profile row.
 * Row Level Security guarantees these queries only ever touch their own row.
 */
export function useProfile(userId: string | undefined): UseProfileResult {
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

  const updateDisplayName = useCallback(
    async (name: string) => {
      if (!userId) throw new Error('Please log in again.')

      const problem = validateDisplayName(name)
      if (problem) throw new Error(problem)

      const { data, error } = await supabase
        .from('profiles')
        .update({ display_name: name.trim() })
        .eq('id', userId)
        .select()
        .single()

      if (error) throw new Error('Could not save your name. Please try again.')
      setState(current => ({ ...current, profile: data }))
    },
    [userId],
  )

  return { ...state, updateDisplayName }
}
