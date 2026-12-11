import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and fill them in.',
  )
}

/**
 * The single browser-side Supabase client.
 *
 * The publishable key is safe to ship to the browser: it only identifies the
 * project. Row Level Security policies decide what each signed-in user can
 * read or write.
 */
export const supabase = createClient<Database>(supabaseUrl, supabaseKey)
