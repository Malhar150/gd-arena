# GD Arena

Practise placement-style group discussions (GDs) against 5 AI participants, then get an honest scorecard.

**Status:** phase 2 of 5 complete.

- Phase 1: scaffold, styling, React Bits components, email + password auth, profile page.
- Phase 2: the live GD. Setup screen, a text discussion with 5 AI characters run by a hidden
  "director", timer, cut-ins, invitations to speak, conclusions, and a saved transcript.
- Next: phase 3 (scorecard), phase 4 (dashboard history and landing hero), phase 5 (full deployment guide).

## Stack

- Vite + React + TypeScript + Tailwind CSS v4
- Supabase: Auth, Postgres with Row Level Security, Edge Functions (Deno)
- Gemini API (default `gemini-3.5-flash-lite`), called only from Edge Functions
- [React Bits](https://github.com/DavidHDev/react-bits) components in `src/components/reactbits/`
- Vitest for unit tests

## Run it locally

You need Node.js 22 or newer.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your Supabase project URL and
   publishable key (Supabase dashboard → Project Settings → API Keys).
3. `npm run dev`, then open http://localhost:5173.

The GD room calls the `gd-director` Edge Function, which needs the Gemini key (next section).
To work on the UI without using any Gemini quota, add `VITE_MOCK_DIRECTOR=true` to `.env.local`:
the panel then speaks canned lines. This flag only works in `npm run dev` and is stripped from production builds.

## Edge Functions and the Gemini key

| Function | What it does |
| --- | --- |
| `gd-director` | Picks who speaks next and writes their lines (one Gemini call per batch of 1-3 lines) |
| `llm-health` | Diagnostic: is the key set, and does one tiny call work? |

Both require a signed-in user (`verify_jwt`). Code shared by the functions lives in `supabase/functions/_shared/`:

- `llm.ts` is the **only** file that talks to the LLM provider. Switching providers means rewriting this file.
- `gd-contract.ts` holds the request and response types; the React app imports the same file, so both sides stay in sync.

Set the secrets once, in the Supabase dashboard (Edge Functions → Secrets) or with the CLI:

```bash
supabase secrets set GEMINI_API_KEY=your-key-from-google-ai-studio
```

Optional: `GEMINI_MODEL` overrides the model without a code change. Flash-Lite is the default because the
larger Flash models took 13-85 seconds per reply on the free tier, which is far too slow for a live discussion.

Deploy the functions with the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase functions deploy gd-director --project-ref your-project-ref
```

```bash
supabase functions deploy llm-health --project-ref your-project-ref
```

### Free-tier limits

A 5-minute GD makes roughly 15-25 director calls; a 15-minute GD makes roughly 45-70.
When Gemini answers 429 (rate limited), `llm.ts` retries with backoff and the room shows
"The panel is thinking…" until it recovers. There is no per-user quota yet, so any signed-in
account can use up the shared daily limit.

## How the GD engine works

- `src/features/gd/engine/GdEngine.ts` is a plain TypeScript class (no React) that owns the clock,
  the transcript and the pacing rules. The room page subscribes to it with `useSyncExternalStore`.
- The director returns a short batch of lines; the engine plays them 2-5 seconds apart with a typing
  indicator. When the user speaks, unplayed lines are dropped and the panel reacts to the new message.
- Rules the model cannot break are enforced in code (`supabase/functions/gd-director/turns.ts`):
  no speaker twice in a row, only cut-ins can interrupt, Ananya invites a silent user after 4 panel lines,
  and in the conclusion round at most two panellists sum up before the user gets the last word.
- Every line is saved to `gd_messages` as it appears, so a reload resumes the same GD.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (director rules and GD engine) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run check:bundle` | Fail if any secret key ended up in `dist/` |
| `npm run verify` | Lint, tests, build and secret check in one go |
| `node --env-file=.env.local scripts/check-rls.mjs a@x.com passA b@x.com passB` | Prove user B cannot read or change user A's profile, GDs or messages |

## Project layout

```
src/
  components/          shared UI (header, logo, loader, button styles)
    reactbits/         React Bits components, copied unchanged
  features/
    auth/              session context, sign-in/sign-up calls, route guards
    profile/           loading the signed-in user's profile
    gd/                characters, topics, API calls, the GD engine and room components
  lib/                 Supabase client and generated database types
  pages/               one file per route
supabase/
  functions/           Edge Functions (Deno); _shared/ is used by all of them
  migrations/          SQL migrations, applied in order
scripts/               build and security checks
```

## Security rules

- Only `VITE_` variables reach the browser, and both are public by design.
- Secret keys (Gemini, Supabase `service_role` / `sb_secret_`) live only in Supabase Edge Function secrets.
- Every table has Row Level Security; users can only read and write their own rows.
- A GD can only receive new messages while it is live, and users can only change a session's
  status and end time (column-level grants), never its score.
