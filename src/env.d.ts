/// <reference types="vite/client" />

// Typed access to the environment variables Vite exposes to the browser.
// Only variables prefixed with VITE_ are ever bundled, and they are public.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** Development only: "true" replaces the AI panel with canned lines (no Gemini calls). */
  readonly VITE_MOCK_DIRECTOR?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
