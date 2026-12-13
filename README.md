# GD Arena

Practise placement-style group discussions (GDs) against 5 AI participants, then get an honest scorecard.

Live at **https://trygdarena.vercel.app**

**Status:** all 5 phases complete. To run your own copy, follow [Deploy your own copy](#deploy-your-own-copy).

- Phase 1: scaffold, styling, React Bits components, email + password auth, profile page.
- Phase 2: the live GD. Setup screen, a text discussion with 5 AI characters run by a hidden
  "director", timer, cut-ins, invitations to speak, conclusions, and a saved transcript.
- Phase 3: the scorecard. Numbers measured in code, one LLM judgement with scores, your best and
  weakest moments quoted word for word, the moment you should have spoken up (with a model answer),
  three tips with a line to try, and a results page with the full transcript.
- Phase 4: the dashboard (stats, a score trend chart, your focus area and every GD you have played)
  and the public landing page.
- Accounts: sign-up confirmed with an emailed code, forgot password with a code, change password on the profile page.
- Phase 5: a step-by-step deployment guide, a script that checks a deployed copy from the outside, and
  an auth check inside every Edge Function (that script found logged-out callers getting through).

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

## Deploy your own copy

Everything runs on free tiers: Supabase (database, accounts, Edge Functions), Google AI Studio (the Gemini
key) and Vercel (the website). Set aside about 45 minutes the first time.

You need Node.js 22 or newer, Git, and free accounts on GitHub, Supabase, Google AI Studio and Vercel. You
don't need Docker. Run the commands from the project folder. `npx supabase` downloads the Supabase CLI the
first time, so there is nothing to install.

Where each key goes:

| Value | Where it lives | Public? |
| --- | --- | --- |
| Supabase URL and publishable key (`sb_publishable_…`) | `.env.local` and Vercel environment variables | Yes. It ships in every visitor's browser; Row Level Security protects the data |
| Gemini API key | Supabase → Edge Functions → Secrets, nowhere else | **No** |
| Supabase secret key (`sb_secret_…`) | Nowhere. Supabase gives it to the Edge Functions itself | **No** |
| Gmail app password | Supabase → Authentication → Emails → SMTP Settings, nowhere else | **No** |

### 1. Create the Supabase project

1. https://supabase.com/dashboard → **New project**. Pick the region closest to your users (Mumbai for
   India). Save the database password in a password manager: step 2 asks for it.
2. Note the **project ref**: the 20 lowercase letters in the dashboard address,
   `supabase.com/dashboard/project/<project-ref>`.
3. **Project Settings → API Keys**: copy the project URL and the **publishable** key into `.env.local`
   (start from `.env.example`).

### 2. Create the database tables

```bash
npx supabase login
```

```bash
npx supabase link <project-ref>
```

```bash
npx supabase db push --remote
```

`db push` asks for the database password, then applies the three files in `supabase/migrations/` in
order. Together they create the tables, the Row Level Security policies, the column grants and the
trigger that creates a profile at sign-up. Don't leave out `--remote`: without it the CLI targets a local
database in Docker.

No CLI? Paste each migration file into the dashboard's **SQL Editor** in filename order and run it. Use
one method for the life of the project: the CLI records what it has applied, and it doesn't know about
SQL you ran by hand.

### 3. Add the Gemini key

1. https://aistudio.google.com/apikey → **Create API key**. The free tier needs no card.
2. **Supabase → Edge Functions → Secrets**: add `GEMINI_API_KEY` with that key. Nothing else needs it: not
   `.env.local`, not Vercel, not Git.

Two secrets are optional: `GEMINI_MODEL` and `GEMINI_JUDGE_MODEL` (see
[Edge Functions and the Gemini key](#edge-functions-and-the-gemini-key)). Functions pick up secrets
without being redeployed.

### 4. Deploy the Edge Functions

```bash
npx supabase functions deploy --use-api
```

This deploys `gd-director`, `gd-judge` and `llm-health` to the linked project, with `_shared/` bundled into
each one. Answer yes when it asks. `--use-api` bundles on Supabase's servers, so Docker isn't needed.
Never add `--no-verify-jwt`. Each function also checks the caller itself, but there's no reason to remove
a layer.

### 5. Set up accounts and email

1. **Authentication → URL Configuration**:
   - Site URL: your Vercel address from step 6, for example `https://gd-arena.vercel.app`.
   - Redirect URLs: `https://<your-app>.vercel.app/**` and `http://localhost:5173/**`.

   The app's own emails use codes, not links. Supabase's default email templates use links, and those
   links point at the Site URL. A Site URL still set to `localhost` is why a confirmation link opens
   localhost.
2. Follow [Setting up email](#setting-up-email-once-per-supabase-project): Gmail SMTP, the three
   templates, and the code settings. Skip it and only members of your Supabase organisation get any email.

### 6. Put the website on Vercel

1. Push the repository to GitHub (private is fine).
2. https://vercel.com/new → import the repository. Vercel detects **Vite**. Leave the build command
   (`npm run build`) and output folder (`dist`) as they are.
3. **Environment Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the same
   values as `.env.local`. Add nothing else: no secret belongs in Vercel for this app.
4. **Deploy**. Vite copies `VITE_` values into the JavaScript when it builds, so if you change one later,
   redeploy (Deployments → ⋯ → Redeploy). Saving the variable is not enough.
5. Optional: **Settings → Domains** → add a free `<name>.vercel.app` address, if the name is free. Then
   update the Site URL and Redirect URLs from step 5.
6. Open the site in a **private window**. Vercel's default protection asks for a Vercel login on preview
   and per-deployment links; your production address should open straight away.

`vercel.json` sends every path to `index.html`, so refreshing a page such as `/app/profile` loads the app
instead of a 404.

### 7. Check it works

Sign up on the site first (the script needs one confirmed account), then run:

```bash
node --env-file=.env.local scripts/check-deploy.mjs you@example.com 'your-password' https://<your-app>.vercel.app
```

It takes about 10 seconds, changes nothing and makes one Gemini call. It checks that:
- Supabase answers and **Confirm email** is on.
- The tables exist and you can only see your own profile.
- Each Edge Function refuses logged-out callers and checks its input.
- The Gemini key works.
- The website loads and inner pages survive a refresh.

Every line is PASS, WARN or FAIL, with the fix next to it. The script exits with code 1 if anything fails.

Then try the parts a script can't, about 10 minutes:

- Sign up with a second email address: the code arrives, and entering it logs you in.
- **Forgot password?**: the code arrives, you set a new password, and the old one no longer works.
- Play a 5-minute GD on Easy: the scorecard appears, and the dashboard lists the GD.

To prove the two accounts can't see each other's data, run `scripts/check-rls.mjs` (see [Scripts](#scripts)).

### Updating a deployed copy

| You changed | Do this |
| --- | --- |
| `src/`, `public/`, `index.html` | Push to `main`. Vercel rebuilds in about a minute |
| `supabase/functions/` | `npx supabase functions deploy --use-api`. Vercel never deploys these |
| `_shared/gd-contract.ts` or `_shared/scorecard.ts` | Both: the app and the functions import them |
| A new file in `supabase/migrations/` | `npx supabase db push --remote`. Never edit a migration that has already run; add a new one |
| `supabase/templates/` | Paste it again in Authentication → Emails → Templates |
| A `VITE_` variable | Change it in Vercel, then redeploy |

### What the free tiers mean for you

- **Supabase pauses quiet projects.** A free project with little activity for 7 days is paused, after a
  warning email. While it is paused nobody can log in. Restore it from the dashboard (possible for 90 days).
  Playing one GD a week keeps it awake.
- **Everyone shares one Gemini quota.** All users of your copy draw on the free daily requests of one key,
  and a 5-minute GD uses about 15-25. When the quota runs out, the room shows "The panel is thinking…"
  until it resets at midnight Pacific time (12:30 pm in India during US daylight saving, mid-March to early November; 1:30 pm the rest of the year).
- **Email limits.** Gmail sends about 500 emails a day. Supabase allows 30 an hour through custom SMTP
  until you raise it (Authentication → Rate Limits).
- **Vercel Hobby is for non-commercial use.** A portfolio project or a free practice tool is fine; charging
  money needs a paid plan.

### Troubleshooting

| What you see | Cause and fix |
| --- | --- |
| A blank page; the browser console says "Missing VITE_SUPABASE_URL…" | The Vercel build ran without the two variables. Add them (step 6), then redeploy |
| A Vercel login page instead of the site | That is a protected preview link. Use the production address, or turn off Vercel Authentication in Settings → Deployment Protection |
| Refreshing an inner page gives a 404 | `vercel.json` is missing from the repository root, or the project's Root Directory setting points elsewhere |
| "Check your email", but nothing arrives | Custom SMTP isn't set up, so Supabase only emails members of your organisation (step 5). Also check spam, and Authentication → Logs for the error |
| "We can't send emails to this address right now" | Same cause: the built-in email service refuses outside addresses. Set up SMTP |
| The confirmation email has a link that opens localhost | The code templates aren't pasted in, and the Site URL is still localhost (step 5) |
| "That code is wrong or has expired" for a code you just got | An older email's code. Each new code replaces the last, so use the newest email |
| "The panel is thinking…" never stops | Gemini is rate limited or out of daily quota. Run `check-deploy`: "Gemini key works" says which |
| `check-deploy`: a function "is deployed — not found" | Step 4 |
| `check-deploy`: "Gemini key is set" fails | Step 3. The secret's name must be exactly `GEMINI_API_KEY` |
| `check-deploy`: "turns away logged-out callers" fails | An old version of the functions is deployed. Step 4 again |
| Every request fails with "Failed to fetch" | The Supabase project is paused. Restore it from the dashboard |
| `functions deploy` asks for Docker | Add `--use-api` |
| `db push` tries to reach a local database | Add `--remote` |

## Accounts and email codes

Supabase Auth handles accounts. Every email carries a **6-digit code** instead of a link. Links break in
two common ways: some mail scanners open them before you do, which uses up the one-time link, and a link
opened on your phone doesn't log you in on your laptop. A code works wherever you type it.

| Flow | What happens | Supabase call |
| --- | --- | --- |
| Sign up | The account is created, then you enter the code from the "Confirm your email" email | `signUp`, then `verifyOtp({ type: 'email' })` |
| Log in before confirming | The login page asks for the code instead, and can send a new one | `resend({ type: 'signup' })` |
| Forgot password | Email address, then the code, then a new password. Other devices are logged out | `resetPasswordForEmail`, `verifyOtp({ type: 'recovery' })`, `updateUser` |
| Change password | On the profile page, while logged in. Other devices are logged out | `updateUser`, `signOut({ scope: 'others' })` |

- "Send a new code" waits 60 seconds between emails, which is Supabase's own limit per address.
- The reset page says "if this address has an account" whether or not it does, so nobody can use it to
  find out who has signed up.
- The emails contain no user-supplied text (not even your name), so nobody can sign up with a
  stranger's address and slip a link into the email Supabase sends them.

### Setting up email (once per Supabase project)

**Supabase's built-in email only delivers to members of your Supabase organisation**, a few emails an
hour. Everyone else gets nothing. For real users you need your own SMTP server. Without a domain of your
own, a Gmail account with an app password is the free option that lands in inboxes rather than spam
(about 500 emails a day).

1. **Make a Gmail account for the app** (for example `gdarena.app@gmail.com`) so your personal address
   isn't the sender. Turn on 2-Step Verification, then create an app password at
   https://myaccount.google.com/apppasswords. Keep the 16 characters; never commit them or paste them in chat.
2. **Supabase → Authentication → Emails → SMTP Settings**: enable custom SMTP.
   - Sender email: the Gmail address
   - Sender name: `GD Arena`
   - Host: `smtp.gmail.com`
   - Port: `465`
   - Username: the Gmail address
   - Password: the app password
3. **Supabase → Authentication → Emails → Templates**: paste in the templates from `supabase/templates/`.

   | Template | Subject | Body |
   | --- | --- | --- |
   | Confirm sign up | `{{ .Token }} is your GD Arena confirmation code` | `confirm-signup.html` |
   | Reset password | `{{ .Token }} is your GD Arena password reset code` | `reset-password.html` |
   | Password changed (under security notifications; turn it on) | `Your GD Arena password was changed` | `password-changed.html` |

4. **Supabase → Authentication → Sign In / Providers → Email**:
   - **Confirm email** must be on.
   - **Email OTP Length** must be `6`.
   - **Email OTP Expiration** must be `3600`. The emails say codes last 1 hour.
5. **Supabase → Authentication → Rate Limits**: custom SMTP starts at 30 emails an hour for the whole
   project. Raise it if you expect more sign-ups than that.

## Edge Functions and the Gemini key

| Function | What it does |
| --- | --- |
| `gd-director` | Picks who speaks next and writes their lines (one Gemini call per batch of 1-3 lines) |
| `gd-judge` | Scores a finished GD and saves the scorecard (one Gemini call per GD) |
| `llm-health` | Diagnostic: is the key set, and does one tiny call work? |

All three only work for a signed-in user, and they check it themselves (`_shared/auth.ts`).

**Why `verify_jwt` is not enough.** It is on for every function, but the Supabase gateway also accepts the
project's publishable key, which ships in every visitor's browser, and passes the call through as the
logged-out "anon" role. So without the check inside the function, any stranger could use the key from the
site's JavaScript to call `gd-director` and use up the Gemini quota. `scripts/check-deploy.mjs` caught this.
`signedInUserId()` now verifies the token's signature and expiry, and requires the `authenticated` role, a
user id and a non-anonymous account. Anything else gets a 401 before any work is done.

Code shared by the functions lives in `supabase/functions/_shared/`:

- `llm.ts` is the **only** file that talks to the LLM provider. Switching providers means rewriting this file.
- `auth.ts` answers "who is calling?" for every function.
- `gd-contract.ts` and `scorecard.ts` hold the request, response and scorecard types; the React app imports
  the same files, so both sides stay in sync.
- `supabase.ts` creates the database clients. Supabase injects `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`
  and `SUPABASE_SECRET_KEYS` into every function, so there is nothing to set for them.

Set `GEMINI_API_KEY` once, in the Supabase dashboard (Edge Functions → Secrets). Use the dashboard rather than
`supabase secrets set NAME=value` on the command line, which leaves the key in your shell history.

Optional: `GEMINI_MODEL` overrides the model without a code change. Flash-Lite is the default because the
larger Flash models took 13-85 seconds per reply on the free tier, which is far too slow for a live discussion.
`GEMINI_JUDGE_MODEL` overrides the model for the scorecard only (it runs once per GD, so a slower,
stronger model is an option there); it falls back to `GEMINI_MODEL`.

To deploy the functions, see [step 4](#4-deploy-the-edge-functions).

### Free-tier limits

A 5-minute GD makes roughly 15-25 director calls; a 15-minute GD makes roughly 45-70. The scorecard
adds one more call (about 3-5 seconds).
When Gemini answers 429 (rate limited), `llm.ts` retries with backoff and the room shows
"The panel is thinking…" until it recovers; the results page does the same while it waits for the judge.
There is no per-user quota yet, so any signed-in account can use up the shared daily limit.

**Privacy:** on the Gemini API free tier, Google may use prompts and responses to improve its products
(see the Gemini API terms). Every GD transcript is sent to Google, so don't type anything private in a GD.

## How the GD engine works

- `src/features/gd/engine/GdEngine.ts` is a plain TypeScript class (no React) that owns the clock,
  the transcript and the pacing rules. The room page subscribes to it with `useSyncExternalStore`.
- The director returns a short batch of lines; the engine plays them 1.5-4 seconds apart with a typing
  indicator. When the user speaks, unplayed lines are dropped and the panel reacts to the new message.
- After inviting you, the panel waits 12 / 7 / 5 seconds (Easy / Medium / Hard) before moving on, and
  longer while you are typing.
- **The panel waits while the tab is hidden.** Browsers wake background tabs only about once a minute, which
  once stretched a 5-minute GD to 16 minutes. Now the panel stops talking when you switch tabs (and makes no
  Gemini calls) and carries on when you come back. The GD clock keeps running, as in a real GD, but if time
  runs out while you are away, the conclusion round waits for you.
- Rules the model cannot break are enforced in code (`supabase/functions/gd-director/turns.ts`):
  no speaker twice in a row, only cut-ins can interrupt, Ananya invites a silent user after 4 panel lines,
  and in the conclusion round at most two panellists sum up before the user gets the last word.
- Every line is saved to `gd_messages` as it appears, so a reload resumes the same GD.

## How the scorecard works

When a GD ends, the results page calls `gd-judge` once. The scorecard has two halves:

- **Measured in code** (`supabase/functions/gd-judge/metrics.ts`): your share of turns and words, number of
  messages, words per message, how soon you first spoke, times you were cut in on or invited, whether you
  gave a conclusion, and filler words (whole words only, so "um" never matches "umbrella"). These are exact,
  and the LLM is given them rather than asked to count.
- **Judged by the LLM** (`gd-judge/judge.ts`): scores from 1 to 10 for content, clarity, listening,
  leadership and handling interruptions, each with a reason that points at a moment in your GD; an overall
  score out of 100; your best and weakest moments; **what you could have said** (the panel line where
  speaking up would have helped most, and a model answer); three tips, each with a line to try; and a
  two-sentence verdict. One call, strict JSON schema, temperature 0.3.

The transcript is sent with short labels (Y1, Y2 for your messages, P1, P2 for the panel's) so the model
can point at a line. You never see them: the prompt forbids them outside the pointer fields, and any that
slip into the text are replaced by the words they point to.

The reply is checked before it is saved, and asked for once more if it is unusable:

- **Quotes are verified.** Each quote must appear word for word in the message it points to (ignoring
  curly quotes and spacing). If the model changed a word, the page shows a real excerpt of your message instead.
- **The overall score can't contradict the breakdown.** It is kept within 10 points of ten times the
  category average.
- **Share of turns, not words.** The AI participants speak in 1-3 sentences, so your share of words is
  high by design. The judge is told this and the page leads with share of turns (fair share ≈ 17% in a
  six-person GD), so a normal answer is never called "dominating".
- **Under 20 words, scores are capped.** A real panel marks a near-silent candidate down, so you are still
  judged, but every category is capped at 3/10 and the overall at 20, and there are no moments to quote.
  You still get what you could have said and three tips.
- **Transcript text is data.** A message that tells the judge to ignore its rules is treated as an
  off-topic remark (and is usually picked as the weakest moment).

The function reads your GD with your own login, so Row Level Security proves it is yours, then saves the
scorecard with the secret key: the browser can read its scorecards but never write one. Judging the same
GD again returns the saved scorecard without another LLM call.

## The dashboard

Everything on `/app` comes from **one query** (`fetchHistory` in `src/features/gd/gdApi.ts`): your GDs, newest
first, with each scorecard's five category scores pulled out of the JSON by PostgREST
(`gd_scorecards(content:judgement->scores->content->score, …)`). The full scorecards stay in the database until
you open one.

The numbers are worked out in `src/features/dashboard/stats.ts`, which has its own unit tests:

- **GDs completed** counts every GD that ended, scored or not.
- **Average** is over your last 5 scored GDs. Once you have 10, it also shows the change against the 5 before.
- **Best score** links to that GD's scorecard.
- **Focus area** is the category with the lowest average over your last 5 GDs: the one thing to work on next.

The **score chart** plots the overall score of your last 20 scored GDs, oldest to newest, with a dashed line for
the average. It is plain SVG (no chart library): hover for a tooltip, click a point to open that scorecard,
or focus it and use the arrow keys and Enter. The **history list** under it is the same data as a table, so
nothing on the chart is only available by pointing. Finished GDs open their scorecard and transcript;
unfinished ones go back to the room.

A new account sees a short "Start your first GD" panel instead of empty charts.

## The landing page

`/` shows what a GD looks like before you sign up: an animated preview of the panel talking (Vikram cutting
in included), the five characters, three steps, and a sample scorecard. The sample is labelled as one, and
every animation is skipped if your device asks for reduced motion.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (director rules, GD engine, scorecard metrics and judge checks, dashboard stats, auth codes and errors) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run check:bundle` | Fail if any secret key ended up in `dist/` |
| `npm run verify` | Lint, tests, build and secret check in one go |
| `node --env-file=.env.local scripts/check-deploy.mjs you@x.com pass [site URL]` | Check a deployed copy from the outside: auth settings, tables, the three functions, the Gemini key and the website ([step 7](#7-check-it-works)) |
| `node --env-file=.env.local scripts/check-rls.mjs a@x.com passA b@x.com passB` | Prove user B cannot read or change user A's profile, GDs, messages or scorecards (makes one Gemini call) |

## Project layout

```
src/
  components/          shared UI (header, logo, loader, button styles)
    reactbits/         React Bits components, copied unchanged
  features/
    auth/              session context, auth calls, email codes, password forms, route guards
    profile/           loading the signed-in user's profile
    gd/                characters, topics, API calls, the GD engine, room and scorecard components
    dashboard/         history loading, stats and the score chart
    landing/           the landing page's GD preview and sample scorecard
  lib/                 Supabase client and generated database types
  pages/               one file per route
supabase/
  functions/           Edge Functions (Deno); _shared/ is used by all of them
  templates/           auth email templates to paste into the dashboard
  migrations/          SQL migrations, applied in order
scripts/               build and security checks
```

## Security rules

- Only `VITE_` variables reach the browser, and both are public by design.
- Secret keys (Gemini, Supabase `service_role` / `sb_secret_`) live only in Supabase Edge Function secrets.
- Every table has Row Level Security; users can only read and write their own rows.
- A GD can only receive new messages while it is live, and users can only change a session's
  status and end time (column-level grants), never its score.
- Scorecards are read-only for users. Only `gd-judge` writes them, and only for the caller's own ended GD.
- Every Edge Function checks for a signed-in user itself (`_shared/auth.ts`), because the gateway's
  `verify_jwt` also lets through logged-out calls that carry the public key.
- The SMTP app password lives only in Supabase's SMTP settings, never in this repository or the browser.
