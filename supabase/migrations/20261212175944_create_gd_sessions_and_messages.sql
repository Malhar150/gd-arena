-- Phase 2: one row per group discussion, and one row per message spoken in it.
-- Row Level Security: a user can only ever see and change their own discussions.

create table public.gd_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic text not null check (char_length(topic) between 3 and 200),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  duration_minutes smallint not null check (duration_minutes in (5, 10, 15)),
  status text not null default 'live' check (status in ('live', 'ended')),
  end_reason text check (end_reason in ('time_up', 'user_ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  -- Filled in by the scorecard (phase 3), never by the browser.
  overall_score smallint check (overall_score between 0 and 100),
  constraint ended_sessions_have_end_time check (status = 'live' or ended_at is not null)
);

create index gd_sessions_user_started_idx on public.gd_sessions (user_id, started_at desc);

create table public.gd_messages (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.gd_sessions (id) on delete cascade,
  speaker text not null check (speaker in ('user', 'ananya', 'vikram', 'arjun', 'meera', 'kabir')),
  content text not null check (char_length(content) between 1 and 2000),
  -- e.g. {"interruptsUser": true, "invitesUser": false, "isConclusion": false, "source": "llm"}
  flags jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index gd_messages_session_idx on public.gd_messages (session_id, id);

alter table public.gd_sessions enable row level security;
alter table public.gd_messages enable row level security;

-- Sessions: read, create and end your own.
create policy "Users can read their own sessions"
  on public.gd_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own sessions"
  on public.gd_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'live' and overall_score is null);

-- Only a live session can be updated, so an ended discussion can never be reopened.
create policy "Users can end their own live sessions"
  on public.gd_sessions for update to authenticated
  using ((select auth.uid()) = user_id and status = 'live')
  with check ((select auth.uid()) = user_id);

-- The browser may only end a session; it can never rewrite the topic or set its own score.
revoke update on public.gd_sessions from anon, authenticated;
grant update (status, end_reason, ended_at) on public.gd_sessions to authenticated;

-- Messages: read the messages of your own sessions, and add messages only while the session is live.
-- Messages are never edited or deleted from the browser, so the transcript stays as it happened.
create policy "Users can read messages of their own sessions"
  on public.gd_messages for select to authenticated
  using (exists (
    select 1 from public.gd_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

create policy "Users can add messages to their own live sessions"
  on public.gd_messages for insert to authenticated
  with check (exists (
    select 1 from public.gd_sessions s
    where s.id = session_id and s.user_id = (select auth.uid()) and s.status = 'live'
  ));
