/// <reference types="vite/client" />

// Typed access to the environment variables Vite exposes to the browser.
// Only variables prefixed with VITE_ are ever bundled, and they are public.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
