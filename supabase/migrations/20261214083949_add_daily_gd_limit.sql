-- Daily GD limit: each account can start a set number of GDs in any 24 hours (3 by default),
-- so one person can't use up the Gemini quota that every user shares.
--
-- Everything is enforced here in the database, so the browser can't get around it:
-- 1. profiles.daily_gd_limit holds each account's limit. Users can read it but never change it.
-- 2. gd_sessions.created_at is set by the database. started_at stays as the browser sends it (the
--    room's timer runs on the device clock), so it can't be trusted for counting.
-- 3. A trigger refuses a new GD once the last 24 hours already hold daily_gd_limit of them.
-- 4. my_gd_allowance() tells the app how many are left, with the same count the trigger uses.
--
-- A second, invisible safety net: charge_llm_request() counts each user's Gemini-backed Edge
-- Function requests per day, so nobody can spend the shared quota by calling gd-director in a loop
-- with their own login. Normal use never gets near it.

-- 1. The limit, per account. To change one account's limit, run this in the SQL editor:
--    update public.profiles set daily_gd_limit = 10 where id = '<user id>';
alter table public.profiles
  add column daily_gd_limit smallint not null default 3
  check (daily_gd_limit between 0 and 1000);

comment on column public.profiles.daily_gd_limit is
  'GDs this account may start in any 24 hours. 0 blocks new GDs. Users cannot change it.';

-- Users may change their display name and nothing else (before this, any column was updatable).
revoke update on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- 2. A creation time the browser cannot set (the trigger below overwrites whatever it sends).
--    Existing GDs get their start time, so nobody is locked out by this migration.
alter table public.gd_sessions add column created_at timestamptz;
update public.gd_sessions set created_at = started_at;
alter table public.gd_sessions
  alter column created_at set default now(),
  alter column created_at set not null;

create index gd_sessions_user_created_idx on public.gd_sessions (user_id, created_at desc);

-- 4. How many GDs the signed-in user has left. It runs with the caller's own rights, so Row Level
--    Security limits it to their own profile and GDs.
create function public.my_gd_allowance()
returns table (gd_limit integer, used integer, next_unlock_at timestamptz)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  select p.daily_gd_limit into gd_limit from public.profiles p where p.id = v_user;
  gd_limit := coalesce(gd_limit, 0);

  select count(*) into used
  from public.gd_sessions s
  where s.user_id = v_user and s.created_at > now() - interval '24 hours';

  next_unlock_at := null;
  if gd_limit > 0 and used >= gd_limit then
    -- A GD stops counting when it is 24 hours old. With `used` GDs in the window, the count drops
    -- below the limit when the (used - gd_limit + 1)th oldest of them leaves it.
    select s.created_at + interval '24 hours' into next_unlock_at
    from public.gd_sessions s
    where s.user_id = v_user and s.created_at > now() - interval '24 hours'
    order by s.created_at
    offset used - gd_limit
    limit 1;
  end if;

  return next;
end;
$$;

revoke execute on function public.my_gd_allowance() from public, anon;
grant execute on function public.my_gd_allowance() to authenticated;

-- 3. Refuse a new GD over the limit.
create function public.enforce_daily_gd_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allowance record;
begin
  new.created_at := now();

  -- Only limit people starting their own GDs. A GD for someone else is refused by Row Level
  -- Security anyway, and checking it here would tell the caller about that person's GDs.
  -- The SQL editor and the secret key (no auth.uid()) are not limited.
  if new.user_id is distinct from auth.uid() then
    return new;
  end if;

  -- One GD start at a time per user, so two tabs can't both take the last slot.
  perform pg_advisory_xact_lock(hashtextextended('gd_sessions:' || new.user_id::text, 0));

  select * into v_allowance from public.my_gd_allowance();
  if v_allowance.used >= v_allowance.gd_limit then
    raise exception 'You have used all % GDs for the last 24 hours.', v_allowance.gd_limit
      using errcode = 'P0001', hint = 'daily_gd_limit';
  end if;

  return new;
end;
$$;

-- The function runs only as a trigger, never as an API call.
revoke execute on function public.enforce_daily_gd_limit() from public, anon, authenticated;

create trigger enforce_daily_gd_limit
  before insert on public.gd_sessions
  for each row execute function public.enforce_daily_gd_limit();

-- The safety net: requests per user per day (UTC) to the Edge Functions that call Gemini.
create table public.llm_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  requests integer not null default 0,
  primary key (user_id, day)
);

comment on table public.llm_usage is 'Gemini-backed Edge Function requests per user per UTC day. Written only by charge_llm_request().';

-- Row Level Security with no policies: nobody reads or writes this table through the API.
alter table public.llm_usage enable row level security;
revoke all on public.llm_usage from anon, authenticated;

-- Counts one request for the signed-in user and says whether it is within their budget.
-- The budget is 150 requests per allowed GD (a 15-minute GD uses about 45-70) plus 20 spare,
-- so 470 a day at the default limit of 3. Over budget, the Edge Function answers without calling Gemini.
create function public.charge_llm_request()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_budget integer;
  v_requests integer;
begin
  if v_user is null then
    return false;
  end if;

  select p.daily_gd_limit * 150 + 20 into v_budget from public.profiles p where p.id = v_user;

  insert into public.llm_usage as u (user_id, day, requests)
  values (v_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set requests = u.requests + 1
  returning u.requests into v_requests;

  return v_requests <= coalesce(v_budget, 0);
end;
$$;

revoke execute on function public.charge_llm_request() from public, anon;
grant execute on function public.charge_llm_request() to authenticated;
