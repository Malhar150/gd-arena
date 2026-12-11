# GD Arena

Practise placement-style group discussions (GDs) against 5 AI participants, then get an honest scorecard.

**Status:** phase 1 of 5 complete (scaffold, styling, React Bits components, email + password auth).
The full setup and deployment guide comes in phase 5.

## Stack

- Vite + React + TypeScript + Tailwind CSS v4
- Supabase: Auth, Postgres with Row Level Security, Edge Functions (from phase 2)
- Gemini API, called only from Edge Functions (from phase 2)
- [React Bits](https://github.com/DavidHDev/react-bits) components in `src/components/reactbits/`

## Run it locally

You need Node.js 22 or newer.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your Supabase project URL and
   publishable key (Supabase dashboard → Project Settings → API Keys).
3. `npm run dev`, then open http://localhost:5173.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Type-check and build to `dist/` |
| `npm run check:bundle` | Fail if any secret key ended up in `dist/` |
| `npm run verify` | Lint, build and secret check in one go |
| `node --env-file=.env.local scripts/check-rls.mjs a@x.com passA b@x.com passB` | Prove user B cannot read or change user A's data |

## Project layout

```
src/
  components/          shared UI (header, logo, loader, button styles)
    reactbits/         React Bits components, copied unchanged
  features/
    auth/              session context, sign-in/sign-up calls, route guards
    profile/           loading the signed-in user's profile
  lib/                 Supabase client and generated database types
  pages/               one file per route
supabase/
  migrations/          SQL migrations, applied in order
scripts/               build and security checks
```

## Security rules

- Only `VITE_` variables reach the browser, and both are public by design.
- Secret keys (Gemini, Supabase `service_role` / `sb_secret_`) live only in Supabase Edge Function secrets.
- Every table has Row Level Security; users can only read and write their own rows.
