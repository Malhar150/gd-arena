import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { FullPageLoader } from './components/FullPageLoader'
import { ScrollToTop } from './components/ScrollToTop'
import { GuestOnly, RequireAuth } from './features/auth/RouteGuards'

// Each page is loaded only when it is first visited, which keeps the first download small.
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })))
const AuthPage = lazy(() => import('./pages/AuthPage').then(m => ({ default: m.AuthPage })))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })))
const GdSetupPage = lazy(() => import('./pages/GdSetupPage').then(m => ({ default: m.GdSetupPage })))
const GdRoomPage = lazy(() => import('./pages/GdRoomPage').then(m => ({ default: m.GdRoomPage })))
const GdResultsPage = lazy(() => import('./pages/GdResultsPage').then(m => ({ default: m.GdResultsPage })))

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route element={<GuestOnly />}>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
        </Route>
        {/* Not guest-only: a correct reset code logs the user in halfway through. */}
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/app" element={<DashboardPage />} />
          <Route path="/app/profile" element={<ProfilePage />} />
          <Route path="/app/gd/new" element={<GdSetupPage />} />
          <Route path="/app/gd/:sessionId" element={<GdRoomPage />} />
          <Route path="/app/gd/:sessionId/results" element={<GdResultsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
