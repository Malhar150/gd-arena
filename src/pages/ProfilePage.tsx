import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import { buttonClass } from '../components/ui/button'
import { inputClass } from '../components/ui/input'
import { useAuth } from '../features/auth/AuthContext'
import { NewPasswordForm } from '../features/auth/components/NewPasswordForm'
import { MAX_NAME_LENGTH, useProfile } from '../features/profile/useProfile'

type Status = { kind: 'success' | 'error'; text: string }

const memberSinceFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

/** Lets a signed-in user see their account details, change their display name and change their password. */
export function ProfilePage() {
  const { user } = useAuth()
  const { profile, loading, error, updateDisplayName } = useProfile(user?.id)

  // null means "not edited yet", so the field shows the saved name without
  // needing an effect to copy it into state once the profile loads.
  const [draftName, setDraftName] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [saving, setSaving] = useState(false)
  const [passwordChanged, setPasswordChanged] = useState(false)

  const savedName = profile?.display_name ?? ''
  const nameValue = draftName ?? savedName
  const unchanged = nameValue.trim() === savedName

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    setSaving(true)
    try {
      await updateDisplayName(nameValue)
      setDraftName(null)
      setStatus({ kind: 'success', text: 'Saved. The panel will call you by this name.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save your name.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />

      <main className="mx-auto max-w-2xl px-6 py-12">
        <Link to="/app" className="text-sm text-zinc-400 hover:text-white">
          ← Back to dashboard
        </Link>
        <h1 className="mt-4 text-3xl font-bold text-white">Your profile</h1>
        <p className="mt-2 text-zinc-400">This is how the GD panel will address you.</p>

        {error && (
          <p role="alert" className="mt-6 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-8 space-y-6 rounded-2xl border border-white/10 bg-zinc-900/60 p-8"
          aria-busy={loading}
        >
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-300">Name</span>
            <input
              className={inputClass}
              type="text"
              name="displayName"
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              value={nameValue}
              disabled={loading}
              onChange={e => {
                setDraftName(e.target.value)
                setStatus(null)
              }}
              placeholder={loading ? 'Loading…' : 'Your name'}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-300">Email</span>
            <input className={inputClass} type="email" value={user?.email ?? ''} readOnly />
            <span className="block text-xs text-zinc-500">Your login email can't be changed here.</span>
          </label>

          {profile && (
            <p className="text-sm text-zinc-400">
              Member since {memberSinceFormat.format(new Date(profile.created_at))}
            </p>
          )}

          {status && (
            <p
              role={status.kind === 'error' ? 'alert' : 'status'}
              className={
                status.kind === 'error'
                  ? 'rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300'
                  : 'rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300'
              }
            >
              {status.text}
            </p>
          )}

          <button type="submit" disabled={loading || saving || unchanged} className={buttonClass('primary')}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>

        <section aria-labelledby="password-heading" className="mt-8 rounded-2xl border border-white/10 bg-zinc-900/60 p-8">
          <h2 id="password-heading" className="text-lg font-semibold text-white">
            Change password
          </h2>
          <p className="mt-1 text-sm text-zinc-400">You'll stay logged in here and be logged out on your other devices.</p>
          {passwordChanged && (
            <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              Password changed.
            </p>
          )}
          <NewPasswordForm submitLabel="Change password" onSaved={() => setPasswordChanged(true)} />
        </section>
      </main>
    </div>
  )
}
