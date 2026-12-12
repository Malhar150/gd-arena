-- Phase 3: one scorecard per finished GD.
--
-- metrics:   numbers computed in code from the transcript (share of words, turns, fillers, ...)
-- judgement: the LLM judge's scores, best and weakest moments (quoted verbatim) and tips
--
-- Only the gd-judge Edge Function writes here, with the secret key. The browser can read its own
-- scorecards but can never write one, so nobody can give themselves a better score.

create table public.gd_scorecards (
  session_id uuid primary key references public.gd_sessions (id) on delete cascade,
  metrics jsonb not null,
  judgement jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.gd_scorecards enable row level security;

create policy "Users can read scorecards of their own sessions"
  on public.gd_scorecards for select to authenticated
  using (exists (
    select 1 from public.gd_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

-- No insert, update or delete policies, and no write grants either: defence in depth.
revoke all on public.gd_scorecards from anon;
revoke insert, update, delete, truncate on public.gd_scorecards from authenticated;
