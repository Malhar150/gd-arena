// The safety net behind the daily GD limit. Every request that is about to call Gemini is counted
// against the caller's daily budget: 150 requests per GD they may start, plus 20 (see the
// add_daily_gd_limit migration). A 15-minute GD uses about 45-70, so normal use never gets near it.
// It stops one account from spending everyone's shared quota by calling a function in a loop.

import { adminClient } from './supabase.ts'

/**
 * Counts one request for this user (an id from signedInUserId, never from the request body).
 * False means they are over today's budget, so the caller must not call Gemini.
 */
export async function chargeLlmRequest(userId: string): Promise<boolean> {
  const { data, error } = await adminClient().rpc('charge_llm_request', { p_user_id: userId })
  if (error) {
    // A database hiccup should not stop a GD mid-sentence: the daily GD limit still applies,
    // so letting this one request through risks very little.
    console.error(`Could not count the request: ${error.message}`)
    return true
  }
  return data === true
}
