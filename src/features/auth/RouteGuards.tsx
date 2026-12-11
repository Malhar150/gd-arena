import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageLoader } from '../../components/FullPageLoader'
import { useAuth } from './AuthContext'

/** Shape of router state we pass to /login so we can send the user back afterwards. */
export interface RedirectState {
  from?: string
}

/** Only lets signed-in users through; everyone else goes to /login. */
export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoader />
  if (!user) {
    const state: RedirectState = { from: location.pathname }
    return <Navigate to="/login" replace state={state} />
  }
  return <Outlet />
}

/** For /login and /signup: signed-in users skip straight to the app. */
export function GuestOnly() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoader />
  if (user) {
    const from = (location.state as RedirectState | null)?.from
    return <Navigate to={from ?? '/app'} replace />
  }
  return <Outlet />
}
