<div align="center">

# GD Arena

**Practise placement-style group discussions against 5 AI panellists, then get an honest scorecard.**

[![Try it live](https://img.shields.io/badge/try_it_live-trygdarena.vercel.app-8b5cf6?style=for-the-badge)](https://trygdarena.vercel.app)

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_%C2%B7_Postgres_%C2%B7_Edge_Functions-3ecf8e?logo=supabase&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-3.5_Flash--Lite-4285f4?logo=googlegemini&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-hosted-000?logo=vercel&logoColor=white)
![Cost](https://img.shields.io/badge/running_cost-%E2%82%B90-22c55e)

[See it](#see-it) · [Meet the panel](#meet-the-panel) · [How it works](#how-it-works) · [Daily limits](#daily-limits) · [Run it locally](#run-it-locally) · [Deploy your own](#deploy-your-own-copy) · [FAQ](#faq)

<img src="docs/readme/gd-room.gif" alt="A live GD: the panel replies in turn while the user types a point" width="880">

</div>

## Why it exists

Placement GDs are hard to practise alone. You need five people who talk over each other, someone who drags
the topic off course, and an evaluator who tells you the truth. GD Arena gives you all of them, any time:

- **A panel with personalities.** One moderator, one bully, one analyst, one quiet thinker and one who
  wanders off-topic. They interrupt you, invite you in when you go quiet, and argue back.
- **A panel you can hear, and talk to.** Each panellist reads their lines aloud in their own voice (Indian
  English where your browser has it), and they wait for each other to finish. Tap the mic to say your point
  instead of typing it.
- **A scorecard that quotes you.** Your best and weakest lines word for word, the moment you should have spoken
  up (with a model answer), and three tips you can use in the next GD.
- **Practice that loops.** **Try this topic again** from any scorecard, and the next scorecard shows what
  changed since your last try, category by category.
- **Progress over time.** A dashboard with your score trend and the one skill to work on next.

## See it

<table>
  <tr>
    <td width="50%"><img src="docs/readme/landing.png" alt="Landing page with an animated preview of a GD"><br><sub><b>Landing page.</b> An animated preview of the panel, before you sign up.</sub></td>
    <td width="50%"><img src="docs/readme/room.png" alt="The GD room mid-discussion"><br><sub><b>The GD room.</b> Timer, the panel, and your messages in one transcript.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/readme/scorecard.png" alt="A scorecard with an overall score and category scores"><br><sub><b>Scorecard.</b> Scores with reasons that point at moments in your GD.</sub></td>
    <td width="50%"><img src="docs/readme/dashboard.png" alt="Dashboard with stats, a score chart and GDs left"><br><sub><b>Dashboard.</b> Your trend, your focus area, and how many GDs you have left.</sub></td>
  </tr>
</table>

<details>
<summary><b>On a phone</b> (it is desktop-first, but works on small screens)</summary>
<br>
<p align="center">
  <img src="docs/readme/phone-dashboard.png" alt="The dashboard on a phone" width="260">
  &nbsp;
  <img src="docs/readme/phone-scorecard.png" alt="The scorecard on a phone" width="260">
</p>
</details>

<sub>Screenshots and GIF come from a test account playing real GDs against the real panel and the real judge. The first two GDs were moved back a day or two so the chart spans several days.</sub>

## Meet the panel

Like candidates on a real GD sheet, the panellists are known only by a letter.

| | Panellist | Role | What they do to you |
| :-: | :-: | --- | --- |
| 🔵 | **A** | Moderator | Opens the GD, keeps time, and invites you in after 4 panel lines of silence |
| 🔴 | **B** | The aggressive one | Strong opinions, goes after weak points, and is usually the one who cuts you off |
| 🟢 | **C** | The data guy | Breaks every point into parts and argues from causes, costs and real examples. Asks where your figures come from |
| 🟣 | **D** | The quiet one | Rarely speaks. When she does, it is short and sharp |
| 🟠 | **E** | The off-topic one | Friendly, but drifts into tangents. Practise pulling the group back on track |

A hidden **director** decides who speaks next and writes their lines. Three difficulties change how hard the
panel pushes: **Easy** is polite and nobody interrupts; on **Medium** and **Hard**, type for more than
20 seconds without sending and someone cuts in.

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Room as GD room (browser)
    participant Director as gd-director
    participant Judge as gd-judge
    participant Gemini
    participant DB as Postgres

    You->>Room: Pick a topic, length and difficulty
    Room->>DB: Create the GD (the daily limit is checked here)
    loop Until time is up or you end it
        Room->>Director: The transcript so far
        Director->>Gemini: Who speaks next, and what do they say?
        Gemini-->>Director: 1-3 lines as JSON
        Director-->>Room: The lines, after rule checks in code
        Room->>DB: Save each line as it appears
        You->>Room: Your point
    end
    Room->>Judge: Score this GD
    Judge->>DB: Read the transcript with your login
    Judge->>Judge: Measure turns, words, fillers in code
    Judge->>Gemini: One judging call, strict JSON
    Judge->>DB: Save the scorecard
    Judge-->>Room: Your scorecard
```

```mermaid
flowchart LR
    UI["Browser<br/>React app on Vercel"]
    subgraph supabase["Supabase (Mumbai)"]
        Auth["Auth<br/>email and password"]
        subgraph edge["Edge Functions (Deno)"]
            Sig["sign-up"]
            Dir["gd-director"]
            Jud["gd-judge"]
            Hea["llm-health"]
        end
        DB[("Postgres<br/>Row Level Security")]
    end
    Gem["Gemini API"]

    UI -->|"log in"| Auth
    Sig -->|"new accounts"| Auth
    UI -->|"only your rows"| DB
    UI -->|"your login"| edge
    edge -->|"GEMINI_API_KEY"| Gem
    edge -->|"scorecards, request counts"| DB
```

> [!IMPORTANT]
> The Gemini key never reaches the browser. It lives only in Supabase's Edge Function secrets, and
> `supabase/functions/_shared/llm.ts` is the only file that talks to the LLM, so switching provider means
> rewriting that one file.

## Status

- [x] **Phase 1:** scaffold, styling, React Bits components, email + password auth, profile page
- [x] **Phase 2:** the live GD: setup screen, 5 AI characters run by a hidden director, timer, cut-ins,
  invitations to speak, conclusions, and a saved transcript
- [x] **Phase 3:** the scorecard: numbers measured in code, one LLM judgement, quotes, the missed chance, tips
- [x] **Phase 4:** the dashboard (stats, score trend, focus area, every GD) and the public landing page
- [x] **Accounts:** sign-up, log-in, change password. Sign-up skips the emailed code for now (next item)
- [x] **Phase 5:** deployment guide, a script that checks a deployed copy, an auth check in every Edge Function
- [x] **Daily GD limit:** 3 GDs in any 24 hours per account, enforced by the database
- [ ] **Email on the live site:** custom SMTP isn't working yet. Until it is, sign-up goes through the
  `sign-up` function with no emailed code, and **Forgot password** can't send its code
  ([why, and how to switch back](#sign-up-without-email-for-now))
- [x] **CI:** lint, tests, build, the secret scan and an Edge Function type check on every push and pull request
- [x] **Voices, step 1:** the panel reads its lines aloud, each in their own voice, and nobody talks over
  anyone ([how](#voices))
- [x] **Voices, step 2:** tap the mic and say your point; the panel waits while you talk
  ([how](#speaking-your-points))
- [x] **Retries:** **Try this topic again** on a scorecard, and a "Since your last try" comparison
  ([how](#trying-a-topic-again))

## Daily limits

Every account can start **3 GDs in any 24 hours**. A GD counts for 24 hours after you start it, so the
limit rolls rather than resetting at midnight. The dashboard and setup page show how many are left
("2 of 3 GDs left"), and when none are, the Start buttons are disabled and the page says when the next GD
unlocks.

```mermaid
flowchart TD
    A["You press 'Enter the GD room'"] --> B{"GDs started in the last<br/>24 hours under your limit?"}
    B -->|yes| C["GD created<br/>start time from the server's clock"]
    B -->|no| D["Refused: error P0001, hint daily_gd_limit"]
    D --> E["The page shows when your next GD unlocks"]
```

**Why:** every user shares one free Gemini key, and a 15-minute GD can use 45-70 requests. Without a limit,
one person (or one script) could use up the day's quota for everyone.

<details>
<summary><b>How it's enforced</b> (and why the browser can't get around it)</summary>

- A `BEFORE INSERT` trigger on `gd_sessions` (`enforce_daily_gd_limit`) counts your GDs from the last
  24 hours and refuses one over the limit. It stamps `created_at` with the server's clock, so changing your
  device's clock doesn't help.
- It takes a per-user advisory lock first, so two tabs can't both take your last GD.
- `profiles.daily_gd_limit` (default 3) can't be changed by its owner: users may only update `display_name`.
- `my_gd_allowance()` tells the app your limit, how many you've used and when the next one unlocks.
- **A request budget backs it up.** `gd-director` and `llm-health` count each account's requests per UTC day
  in `llm_usage`, allowing `150 × limit + 20` (470 at the default limit). Past that, `gd-director` answers
  `rate_limited`, so the room shows "The panel is thinking…" instead of calling Gemini. A normal GD never gets
  near it; it stops a script hammering the key through one account. If the count can't be saved, the request
  goes ahead: Gemini's own quota is still the last line.
- `gd-judge` needs no budget: it makes one call per GD and returns the saved scorecard after that.

</details>

<details>
<summary><b>Changing someone's limit</b></summary>

In the Supabase dashboard's **SQL Editor** (find the user's id under Authentication → Users):

```sql
update public.profiles set daily_gd_limit = 10 where id = '<user id>';
```

`0` turns off new GDs for that account; its past GDs and scorecards stay. The owner's own account is limited
too, so raise it the same way. `scripts/check-rls.mjs` starts one GD as user A, so that account needs a GD left.

</details>

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Vite + React 19 + TypeScript + Tailwind CSS v4 | Fast builds, type-checked end to end |
| UI | [React Bits](https://github.com/DavidHDev/react-bits) in `src/components/reactbits/` | Polished animated components, copied unchanged |
| Data and accounts | Supabase: Auth, Postgres with Row Level Security | Users can only ever read and write their own rows |
| Server code | Supabase Edge Functions (Deno) | The only place the Gemini key exists |
| LLM | Gemini API, default `gemini-3.5-flash-lite` | Free tier, and fast enough for a live discussion |
| Hosting | Vercel | Deploys on every push to `main` |
| Tests | Vitest, plus scripts that check a live deployment | Director rules, engine, scorecard, stats, auth, limits |

## Run it locally

You need Node.js 22 or newer.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your Supabase project URL and
   publishable key (Supabase dashboard → Project Settings → API Keys).
3. `npm run dev`, then open http://localhost:5173.

The GD room calls the `gd-director` Edge Function, which needs the Gemini key ([step 3](#3-add-the-gemini-key)).

> [!TIP]
> To work on the UI without using any Gemini quota, add `VITE_MOCK_DIRECTOR=true` to `.env.local`: the panel
> then speaks canned lines. The flag only works in `npm run dev` and is stripped from production builds.

## Deploy your own copy

Everything runs on free tiers: Supabase (database, accounts, Edge Functions), Google AI Studio (the Gemini
key) and Vercel (the website). Set aside about 45 minutes the first time.

You need Node.js 22 or newer, Git, and free accounts on GitHub, Supabase, Google AI Studio and Vercel. You
don't need Docker. Run the commands from the project folder. `npx supabase` downloads the Supabase CLI the
first time, so there is nothing to install.

- [ ] [1. Create the Supabase project](#1-create-the-supabase-project)
- [ ] [2. Create the database tables](#2-create-the-database-tables)
- [ ] [3. Add the Gemini key](#3-add-the-gemini-key)
- [ ] [4. Deploy the Edge Functions](#4-deploy-the-edge-functions)
- [ ] [5. Set up accounts and email](#5-set-up-accounts-and-email)
- [ ] [6. Put the website on Vercel](#6-put-the-website-on-vercel)
- [ ] [7. Check it works](#7-check-it-works)

> [!CAUTION]
> Where each key goes. Put a secret anywhere else and it can leak.
>
> | Value | Where it lives | Public? |
> | --- | --- | --- |
> | Supabase URL and publishable key (`sb_publishable_…`) | `.env.local` and Vercel environment variables | Yes. It ships in every visitor's browser; Row Level Security protects the data |
> | Gemini API key | Supabase → Edge Functions → Secrets, nowhere else | **No** |
> | Supabase secret key (`sb_secret_…`) | Nowhere. Supabase gives it to the Edge Functions itself | **No** |
> | Gmail app password | Supabase → Authentication → Emails → SMTP Settings, nowhere else | **No** |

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

`db push` asks for the database password, then applies the files in `supabase/migrations/` in order. Together
they create the tables, the Row Level Security policies, the column grants, the trigger that creates a profile
at sign-up, and the daily GD limit. Don't leave out `--remote`: without it the CLI targets a local database in
Docker.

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

This deploys `sign-up`, `gd-director`, `gd-judge` and `llm-health` to the linked project, with `_shared/`
bundled into each one. Answer yes when it asks. `--use-api` bundles on Supabase's servers, so Docker isn't needed.

> [!WARNING]
> Never add `--no-verify-jwt`. Each function also checks the caller itself, but there's no reason to remove
> a layer.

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

- [ ] Sign up with a second email address: you go straight to the dashboard. (With working email and
  the original sign-up, the code arrives instead; see [Sign-up without email](#sign-up-without-email-for-now).)
- [ ] **Forgot password?**: the code arrives, you set a new password, and the old one no longer works.
  This needs working email.
- [ ] Play a 5-minute GD on Easy: the scorecard appears, and the dashboard lists the GD and shows
  "2 of 3 GDs left".
- [ ] With sound on, in Chrome or Edge: the panellists speak one at a time, the one speaking shows "speaking…",
  sending a message stops them, and **Voices** in the top bar mutes them.
- [ ] Tap the mic and allow the microphone: whoever is speaking stops, your words appear in the box as you
  talk, and about 2 seconds after you stop they are sent, marked "spoken". Tapping the mic again stops it and
  leaves the words in the box to edit.
- [ ] On a scorecard, **Try this topic again**: the setup page has the same topic, length and difficulty.
  Finish that GD: its scorecard has a "Since your last try" section comparing the two.

To prove the two accounts can't see each other's data, run `scripts/check-rls.mjs` (see [Scripts](#scripts)).

<details>
<summary><b>Updating a deployed copy</b></summary>

| You changed | Do this |
| --- | --- |
| `src/`, `public/`, `index.html` | Push to `main`. Vercel rebuilds in about a minute |
| `supabase/functions/` | `npx supabase functions deploy --use-api`. Vercel never deploys these |
| `_shared/gd-contract.ts` or `_shared/scorecard.ts` | Both: the app and the functions import them |
| A new file in `supabase/migrations/` | `npx supabase db push --remote`. Never edit a migration that has already run; add a new one |
| `supabase/templates/` | Paste it again in Authentication → Emails → Templates |
| A `VITE_` variable | Change it in Vercel, then redeploy |

</details>

<details>
<summary><b>What the free tiers mean for you</b></summary>

- **Supabase pauses quiet projects.** A free project with little activity for 7 days is paused, after a
  warning email. While it is paused nobody can log in. Restore it from the dashboard (possible for 90 days).
  Playing one GD a week keeps it awake.
- **Everyone shares one Gemini quota.** All users of your copy draw on the free daily requests of one key,
  and a 5-minute GD uses about 15-25. The [daily limit](#daily-limits) stops one account from using it all.
  When the quota runs out, the room shows "The panel is thinking…" until it resets at midnight Pacific time
  (12:30 pm in India during US daylight saving, mid-March to early November; 1:30 pm the rest of the year).
- **Email limits.** Gmail sends about 500 emails a day. Supabase allows 30 an hour through custom SMTP
  until you raise it (Authentication → Rate Limits).
- **Vercel Hobby is for non-commercial use.** A portfolio project or a free practice tool is fine; charging
  money needs a paid plan.

</details>

<details>
<summary><b>Troubleshooting</b></summary>

| What you see | Cause and fix |
| --- | --- |
| A blank page; the browser console says "Missing VITE_SUPABASE_URL…" | The Vercel build ran without the two variables. Add them (step 6), then redeploy |
| A Vercel login page instead of the site | That is a protected preview link. Use the production address, or turn off Vercel Authentication in Settings → Deployment Protection |
| Refreshing an inner page gives a 404 | `vercel.json` is missing from the repository root, or the project's Root Directory setting points elsewhere |
| "Check your email", but nothing arrives | Custom SMTP isn't set up, so Supabase only emails members of your organisation (step 5). Also check spam, and Authentication → Logs for the error |
| "We can't send emails to this address right now" | Same cause: the built-in email service refuses outside addresses. Set up SMTP |
| The confirmation email has a link that opens localhost | The code templates aren't pasted in, and the Site URL is still localhost (step 5) |
| "That code is wrong or has expired" for a code you just got | An older email's code. Each new code replaces the last, so use the newest email |
| "The panel is thinking…" never stops | Gemini is rate limited or out of daily quota, or this account used its request budget for the day. Run `check-deploy`: "Gemini key works" says which |
| "You've used all 3 GDs for now" | The [daily limit](#daily-limits). The page says when the next GD unlocks; raise the limit with SQL if needed |
| `check-deploy`: a function "is deployed — not found" | Step 4 |
| `check-deploy`: "Gemini key is set" fails | Step 3. The secret's name must be exactly `GEMINI_API_KEY` |
| `check-deploy`: "turns away logged-out callers" fails | An old version of the functions is deployed. Step 4 again |
| `check-rls`: "User A can create a GD session" fails | User A has no GDs left today. Raise their `daily_gd_limit` ([how](#daily-limits)) |
| Every request fails with "Failed to fetch" | The Supabase project is paused. Restore it from the dashboard |
| "Too many new accounts from your network in the last hour" | The [sign-up limit](#sign-up-without-email-for-now). Wait an hour, or clear old rows: `delete from signup_attempts;` |
| "We can't send emails right now" on Forgot password | Email isn't working yet ([why](#sign-up-without-email-for-now)). Reset the password in Supabase → Authentication → Users |
| `functions deploy` asks for Docker | Add `--use-api` |
| `db push` tries to reach a local database | Add `--remote` |

</details>

## Accounts and email codes

Supabase Auth handles accounts. Every email carries a **6-digit code** instead of a link. Links break in
two common ways: some mail scanners open them before you do, which uses up the one-time link, and a link
opened on your phone doesn't log you in on your laptop. A code works wherever you type it.

| Flow | What happens | Supabase call |
| --- | --- | --- |
| Sign up (for now) | The `sign-up` function creates the account already confirmed, and you're logged in | `functions.invoke('sign-up')`, then `signInWithPassword` |
| Sign up (with working email) | The account is created, then you enter the code from the "Confirm your email" email | `signUp`, then `verifyOtp({ type: 'email' })` |
| Log in before confirming | The login page asks for the code instead, and can send a new one | `resend({ type: 'signup' })` |
| Forgot password | Email address, then the code, then a new password. Other devices are logged out | `resetPasswordForEmail`, `verifyOtp({ type: 'recovery' })`, `updateUser` |
| Change password | On the profile page, while logged in. Other devices are logged out | `updateUser`, `signOut({ scope: 'others' })` |

- "Send a new code" waits 60 seconds between emails, which is Supabase's own limit per address.
- The reset page says "if this address has an account" whether or not it does, so nobody can use it to
  find out who has signed up.
- The emails contain no user-supplied text (not even your name), so nobody can sign up with a
  stranger's address and slip a link into the email Supabase sends them.

### Sign-up without email (for now)

Email isn't working on the live site yet (the Gmail SMTP settings in Supabase need a valid app password),
and with "Confirm email" on, Supabase's own sign-up fails when it can't send the code. So sign-up goes
through the `sign-up` Edge Function instead:

1. The function checks the name, email and password itself.
2. It takes a slot from an hourly limit: **5 sign-ups per network and 30 in total**, counted in the
   `signup_attempts` table. The table stores an HMAC of the caller's IP address, never the address, and
   rows are deleted after a day. The browser can't read or write it.
3. It creates the account with the admin API, already confirmed, and the app logs in with the password.

What this costs, until email works:

- Nobody proves they own the email address they sign up with.
- **Forgot password** can't send its code. The page says emails can't be sent; you can reset a user's
  password yourself in Supabase → Authentication → Users.

**Switching back** once email works (the steps in [Setting up email](#setting-up-email-once-per-supabase-project)
are done and a test sign-up code arrives): change `signUp()` in `src/features/auth/authApi.ts` back to
`supabase.auth.signUp` (it's in the git history), then delete the `sign-up` function in Supabase.

### Setting up email (once per Supabase project)

> [!WARNING]
> **Supabase's built-in email only delivers to members of your Supabase organisation**, a few emails an
> hour. Everyone else gets nothing. For real users you need your own SMTP server.

<details>
<summary><b>Gmail SMTP, the templates and the code settings</b> (about 15 minutes)</summary>

Without a domain of your own, a Gmail account with an app password is the free option that lands in inboxes
rather than spam (about 500 emails a day).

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

</details>

## Under the hood

Each part has a one-line summary; open it for the details.

### Edge Functions and the Gemini key

Four functions and one shared file that talks to Gemini. The three that use Gemini refuse anyone who
isn't signed in; `sign-up` is for people who aren't, so it has an hourly limit instead.

<details>
<summary>Read more</summary>

| Function | What it does |
| --- | --- |
| `sign-up` | Creates a confirmed account without an emailed code ([why](#sign-up-without-email-for-now)). No Gemini |
| `gd-director` | Picks who speaks next and writes their lines (one Gemini call per batch of 1-3 lines) |
| `gd-judge` | Scores a finished GD and saves the scorecard (one Gemini call per GD) |
| `llm-health` | Diagnostic: is the key set, and does one tiny call work? |

The three Gemini functions only work for a signed-in user, and they check it themselves (`_shared/auth.ts`).

**Why `verify_jwt` is not enough.** It is on for every function, but the Supabase gateway also accepts the
project's publishable key, which ships in every visitor's browser, and passes the call through as the
logged-out "anon" role. So without the check inside the function, any stranger could use the key from the
site's JavaScript to call `gd-director` and use up the Gemini quota. `scripts/check-deploy.mjs` caught this.
`signedInUserId()` now verifies the token's signature and expiry, and requires the `authenticated` role, a
user id and a non-anonymous account. Anything else gets a 401 before any work is done.

Code shared by the functions lives in `supabase/functions/_shared/`:

- `llm.ts` is the **only** file that talks to the LLM provider. Switching providers means rewriting this file.
- `auth.ts` answers "who is calling?" for every function.
- `budget.ts` counts each account's requests for the [daily request budget](#daily-limits).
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

**Free-tier limits.** A 5-minute GD makes roughly 15-25 director calls; a 15-minute GD makes roughly 45-70.
The scorecard adds one more call (about 3-5 seconds). When Gemini answers 429 (rate limited), `llm.ts` retries
with backoff and the room shows "The panel is thinking…" until it recovers; the results page does the same
while it waits for the judge. An overloaded Gemini can also leave a request hanging (one took 108 seconds), so
each call gives up after 20 seconds (60 for the scorecard) and is treated like a rate limit: the room asks again
a few seconds later instead of freezing.

</details>

### How the GD engine works

A plain TypeScript class runs the clock and the pacing; rules the model must not break are enforced in code.

<details>
<summary>Read more</summary>

- `src/features/gd/engine/GdEngine.ts` is a plain TypeScript class (no React) that owns the clock,
  the transcript and the pacing rules. The room page subscribes to it with `useSyncExternalStore`.
- The director returns a short batch of lines; the engine plays them 1.5-4 seconds apart with a typing
  indicator. When the user speaks, unplayed lines are dropped and the panel reacts to the new message.
- With [voices](#voices) on, the room calls `setPanelSpeaking()` while a line is read aloud. The next line waits
  for it and then comes in after about a second, and waits that a line starts (your turn after an invitation,
  the conclusion countdown) count from when it has been heard, not from when it appeared.
- While your mic is on, the room calls `setUserSpeaking()` and the panel holds back. Speaking counts as typing,
  so on Medium and Hard someone may still cut in once you have gone on for 20 seconds; only a cut-in line
  gets past the hold.
- After inviting you, the panel waits 12 / 7 / 5 seconds (Easy / Medium / Hard) before moving on, and
  longer while you are typing.
- **The panel waits while the tab is hidden.** Browsers wake background tabs only about once a minute, which
  once stretched a 5-minute GD to 16 minutes. Now the panel stops talking when you switch tabs (and makes no
  Gemini calls) and carries on when you come back. The GD clock keeps running, as in a real GD, but if time
  runs out while you are away, the conclusion round waits for you.
- Rules the model cannot break are enforced in code (`supabase/functions/gd-director/turns.ts`):
  no speaker twice in a row, only cut-ins can interrupt, the moderator (A) invites a silent user after 4 panel lines,
  and in the conclusion round at most two panellists sum up before the user gets the last word.
- **No made-up statistics.** Small models invent figures even when told not to ("roughly sixty percent of
  freshers..."), and a student might repeat one in a real GD. `gd-director/stats.ts` drops any panel line with a
  percentage, a share ("one in five", "a third of"), a big count ("2 crore") or a rupee amount, unless the
  student or the topic gave that number first. The prompt asks for reasons and well-known examples instead.
- Every line is saved to `gd_messages` as it appears, so a reload resumes the same GD.
- On screen and in every prompt the panellists are letters (`SPEAKER_NAMES` in `_shared/gd-contract.ts`). In
  code and in `gd_messages.speaker` they keep the ids `ananya`, `vikram`, `arjun`, `meera` and `kabir`, so GDs
  saved before the switch still open. The director's reply names a letter, and `turns.ts` maps it back to the id.

</details>

### Voices

The panel speaks with the voices built into your browser: no API key, no extra service, ₹0.

<details>
<summary>Read more</summary>

- **Where the voices come from.** `speechSynthesis`, part of the Web Speech API that every major browser has.
  `src/features/gd/voice/voices.ts` gives each panellist a voice: the right gender first (from well-known
  voice names), then a voice nobody else has, then Indian English (`en-IN`). Pitch and speed come from each
  character's `voiceProfile` in `characters.ts`, so two panellists who share a voice still sound different.
- **Best in Chrome and Edge.** Edge on Windows has natural Indian English voices. Safari works too. Some
  browsers, such as Firefox on Linux, may have no voices at all: the room then says so and the GD runs as text.
- **Nobody talks over anyone.** `PanelVoice.ts` reads one line at a time and tells the engine when it starts
  and stops. Long lines are read in short pieces, because Chrome cuts some voices off after about 15 seconds.
  If a voice never reports that it finished, the panel moves on anyway.
- **You can cut in.** Sending a message stops whoever is speaking, as in a real GD. **End GD** does too, and
  the moderator's closing line is heard before the results open.
- **Browsers block sound until you click.** Entering the room from the setup page counts as a click. If you
  open a GD in a new tab or after a restart, the room shows **Turn on voices** until you click or type.
- **Mute** with **Voices** in the top bar. The choice is remembered on that device.
- **Privacy.** Online voices (Chrome's "Google" voices, Edge's voices with "Online" in the name) are made on
  Google's or Microsoft's servers, so the panel's lines, which can include your name or repeat your points, go
  there to be spoken. Voices without those words work offline. Muting keeps everything on your device.

| File | What it does |
| --- | --- |
| `src/features/gd/voice/voices.ts` | Picks a voice for each panellist; splits a line into pieces |
| `src/features/gd/voice/PanelVoice.ts` | Reads lines aloud and reports start and end; handles blocked or missing voices |
| `src/features/gd/voice/browserSpeech.ts` | The only file that touches the browser's `speechSynthesis` |
| `src/features/gd/voice/usePanelVoice.ts` | Connects it to the room: new lines, mute, cutting in, "End GD" |

</details>

### Speaking your points

Tap the mic next to the message box and talk. Your words appear in the box as you speak, and about 2 seconds
after you stop, they are sent. Also free: the browser's own speech-to-text, no API key.

<details>
<summary>Read more</summary>

- **Where it comes from.** `SpeechRecognition` (Chrome, Edge and Safari still call it
  `webkitSpeechRecognition`), the other half of the Web Speech API. Firefox doesn't have it, so the mic
  button only shows where it works. It listens in Indian English (`en-IN`) and falls back to US English.
- **One turn at a time.** The mic is on only while you hold the floor, so it never hears the panel's voices.
  Tapping it stops whoever is speaking. While it is on, the panel waits, as people do in a real GD.
- **When it sends.** After a 2-second pause (`PAUSE_TO_SEND_MS` in `SpeechInput.ts`), with a capital letter and
  a full stop added. Tap the mic again to stop early: the words stay in the box to fix and send. Anything you
  typed before tapping the mic stays in front of what you say.
- **Cut-ins still happen.** On Medium and Hard someone may cut in after 20 seconds, as with typing. The mic
  then stops and your words stay in the box.
- **The judge knows.** Spoken messages are saved with `spoken: true` and marked "spoken" in the transcript.
  The judge is told to ignore missing punctuation and misheard words in them, and never to comment on your
  voice, accent or pace: it only has the text.
- **If something goes wrong** (the mic is blocked, there is no mic, the service is unreachable, or it heard
  nothing), a short note under the box says what happened, and typing always works.
- **Privacy.** Chrome sends your voice to Google, and Edge to Microsoft, to turn it into text; Safari may
  do it on the device. GD Arena never gets the audio, only the text, and saves it like a typed message.
  The setup page says this before you start.

| File | What it does |
| --- | --- |
| `src/features/gd/voice/SpeechInput.ts` | One spoken turn: listens, restarts if the browser stops early, sends after a pause, explains errors |
| `src/features/gd/voice/speechText.ts` | Joins the pieces the browser hears and tidies the final text |
| `src/features/gd/voice/browserRecognition.ts` | The only file that touches the browser's `SpeechRecognition` |
| `src/features/gd/voice/useSpeechInput.ts` | Connects it to the message box (`Composer.tsx`) |

</details>

### How the scorecard works

Exact numbers measured in code, plus one LLM judgement whose quotes are checked word for word before saving.

<details>
<summary>Read more</summary>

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

</details>

### Trying a topic again

Practice works when you act on the tips and check whether they worked, so every scorecard has
**Try this topic again**, and the next scorecard compares the two tries.

<details>
<summary>Read more</summary>

- **The link carries the choice.** `retryLink()` in `src/features/gd/retry.ts` builds
  `/app/gd/new?topic=…&difficulty=…&minutes=…`. The setup page reads it with `readRetryChoice()`, which drops
  anything that isn't a real choice, so a hand-edited link just shows the normal form. A listed topic is
  selected in its category; any other goes in the custom box.
- **Which try it compares with.** `fetchPreviousTry()` in `gdApi.ts` asks for your most recent scored GD on the
  same topic (ignoring capital letters, matched as plain text, not a pattern) that started before this one.
  Unfinished and unscored GDs are skipped. Row Level Security keeps it to your own GDs, like every other query.
- **What it shows.** The overall score and all five categories, before → after, each with a sign (+3, −1, ±0),
  so the colour only repeats what the text says. If the difficulty changed, it says so, because a Hard panel
  scores lower than an Easy one.
- **Tested.** `retry.test.ts` covers the link (punctuation, bad values, over-long topics) and the comparison
  (gains, drops, ties).

</details>

### The dashboard

One query loads everything; the numbers are worked out in a unit-tested module.

<details>
<summary>Read more</summary>

Everything on `/app` comes from **one query** (`fetchHistory` in `src/features/gd/gdApi.ts`): your GDs, newest
first, with each scorecard's five category scores pulled out of the JSON by PostgREST
(`gd_scorecards(content:judgement->scores->content->score, …)`). The full scorecards stay in the database until
you open one. A second, tiny call (`my_gd_allowance`) gives the "GDs left" count.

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

</details>

### The landing page

`/` shows what a GD looks like before you sign up.

<details>
<summary>Read more</summary>

An animated preview of the panel talking (B cutting in included), the five characters, three steps, and
a sample scorecard. The sample is labelled as one, and every animation is skipped if your device asks for
reduced motion.

</details>

## FAQ

<details>
<summary><b>Is it free?</b></summary>

Yes. It runs entirely on free tiers (Supabase, Gemini, Vercel) and costs nothing to run. The catch is shared
quota, which is why there is a [daily limit](#daily-limits).

</details>

<details>
<summary><b>Why only 3 GDs a day?</b></summary>

Every user shares one free Gemini key, and one 15-minute GD can use 45-70 requests. Three GDs in any
24 hours is plenty for steady practice and keeps the panel available for everyone. The owner of a deployed
copy can raise anyone's limit with one line of SQL.

</details>

<details>
<summary><b>Who can see my GDs?</b></summary>

Only you. Every table has Row Level Security, and `scripts/check-rls.mjs` proves that a second account can't
read, change or score your GDs.

**One caveat:** on the Gemini API free tier, Google may use prompts and responses to improve its products
(see the Gemini API terms). Every GD transcript is sent to Google, so don't type anything private in a GD.

</details>

<details>
<summary><b>Why do emails contain a code instead of a link?</b></summary>

Mail scanners sometimes open links before you do, which uses up a one-time link, and a link opened on your
phone doesn't log you in on your laptop. A 6-digit code works wherever you type it.

</details>

<details>
<summary><b>The panel says "The panel is thinking…" for a long time. Is it broken?</b></summary>

Gemini is rate limited, overloaded (each call gives up after 20 seconds) or out of its daily free quota. The room
keeps retrying on its own, with backoff. The quota resets at midnight Pacific time (12:30 pm or 1:30 pm in India,
depending on US daylight saving).

</details>

<details>
<summary><b>Does it work on a phone?</b></summary>

Yes. It is designed for a laptop first, because that's where you'd type long points, but every page works
on a phone.

</details>

<details>
<summary><b>Can I use a different LLM?</b></summary>

Yes. Rewrite `supabase/functions/_shared/llm.ts`; nothing else talks to the provider.

</details>

<details>
<summary><b>Can I speak instead of typing?</b></summary>

Yes, in Chrome, Edge and Safari. Tap the mic next to the message box, allow the microphone, and talk; your
point is sent about 2 seconds after you stop. You can mix the two: type the start, then say the rest. See
[Speaking your points](#speaking-your-points).

</details>

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (director rules, GD engine, scorecard metrics and judge checks, dashboard stats, auth codes and errors, daily-limit wording) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run check:bundle` | Fail if any secret key ended up in `dist/` |
| `npm run verify` | Lint, tests, build and secret check in one go |
| `deno check --node-modules-dir=none --no-lock gd-director/index.ts gd-judge/index.ts llm-health/index.ts sign-up/index.ts` (in `supabase/functions/`) | Type-check the Edge Functions, which the app's build never sees |
| `node --env-file=.env.local scripts/check-deploy.mjs you@x.com pass [site URL]` | Check a deployed copy from the outside: auth settings, tables, the functions, the Gemini key and the website ([step 7](#7-check-it-works)) |
| `node --env-file=.env.local scripts/check-rls.mjs a@x.com passA b@x.com passB` | Prove user B cannot read or change user A's profile, GDs, messages or scorecards, and that nobody can dodge the daily limit from the browser. Starts one GD as user A and makes one Gemini call |

GitHub Actions runs `npm run verify` and the Deno check on every push to `main` and every pull request
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). It needs no secrets and never calls Gemini.

<details>
<summary><b>Project layout</b></summary>

```
src/
  components/          shared UI (header, logo, loader, button styles)
    reactbits/         React Bits components, copied unchanged
  features/
    auth/              session context, auth calls, email codes, password forms, route guards
    profile/           loading the signed-in user's profile
    gd/                characters, topics, API calls, daily allowance, the GD engine, room and scorecard components
    dashboard/         history loading, stats and the score chart
    landing/           the landing page's GD preview and sample scorecard
  lib/                 Supabase client and generated database types
  pages/               one file per route
supabase/
  functions/           Edge Functions (Deno); _shared/ is used by all of them
  templates/           auth email templates to paste into the dashboard
  migrations/          SQL migrations, applied in order
scripts/               build, deployment and security checks
.github/workflows/     CI: the same checks on every push and pull request
docs/readme/           the screenshots and GIF in this README
```

</details>

## Security rules

- Only `VITE_` variables reach the browser, and both are public by design.
- Secret keys (Gemini, Supabase `service_role` / `sb_secret_`) live only in Supabase Edge Function secrets.
- Every table has Row Level Security; users can only read and write their own rows.
- A GD can only receive new messages while it is live, and users can only change a session's
  status and end time (column-level grants), never its score.
- Scorecards are read-only for users. Only `gd-judge` writes them, and only for the caller's own ended GD.
- Every Edge Function that calls Gemini checks for a signed-in user itself (`_shared/auth.ts`), because
  the gateway's `verify_jwt` also lets through logged-out calls that carry the public key.
- `sign-up` is open to logged-out visitors by design, so it checks its input and allows 5 sign-ups per
  network and 30 in total per hour. It stores only an HMAC of the caller's IP, never the address.
- The daily GD limit is enforced by the database, with the server's clock, and users can't change their own
  limit. The request counts behind the budget aren't readable or writable from the browser at all.
- The SMTP app password lives only in Supabase's SMTP settings, never in this repository or the browser.
- Panel voices come from the browser. Online voices send the panel's lines to Google or Microsoft to be
  spoken ([details](#voices)); muting keeps them on the device.
- Speech-to-text also comes from the browser: Chrome sends your voice to Google and Edge to Microsoft. The app
  never receives audio, only the text, and the mic is on only while you tap it
  ([details](#speaking-your-points)).
