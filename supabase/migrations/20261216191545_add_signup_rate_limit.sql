-- Sign-ups go through the sign-up Edge Function, which creates accounts that are confirmed straight
-- away, without an emailed code. With no email to prove the address is real, this limit stops one
-- person from creating accounts in bulk (each new account gets its own daily GDs, and so its own
-- share of the Gemini quota).
--
-- Limits, counted over the last hour: 5 sign-up attempts from one network, 30 in total.

create table public.signup_attempts (
  id bigint generated always as identity primary key,
  -- An HMAC of the caller's IP address, never the address itself. Rows are deleted after a day.
  ip_hash text not null,
  created_at timestamptz not null default now()
);

comment on table public.signup_attempts is 'Recent sign-up attempts, for the hourly sign-up limit. Server only.';

create index signup_attempts_created_at_idx on public.signup_attempts (created_at);
create index signup_attempts_ip_hash_created_at_idx on public.signup_attempts (ip_hash, created_at);

-- Row Level Security with no policies: the browser can neither read nor write this table.
alter table public.signup_attempts enable row level security;
revoke all on public.signup_attempts from anon, authenticated;

-- Takes one sign-up slot for this network, or returns false if the hourly limit is reached.
-- Only the sign-up Edge Function calls it, with the secret key.
create function public.claim_signup_slot(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_per_ip_limit constant integer := 5;
  v_total_limit constant integer := 30;
begin
  -- One caller at a time, so two requests at the same moment can't both take the last slot.
  perform pg_advisory_xact_lock(hashtext('public.claim_signup_slot'));

  delete from public.signup_attempts where created_at < now() - interval '1 day';

  if (select count(*) from public.signup_attempts
      where created_at > now() - interval '1 hour') >= v_total_limit then
    return false;
  end if;

  if (select count(*) from public.signup_attempts
      where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= v_per_ip_limit then
    return false;
  end if;

  insert into public.signup_attempts (ip_hash) values (p_ip_hash);
  return true;
end;
$$;

revoke execute on function public.claim_signup_slot(text) from public, anon, authenticated;
grant execute on function public.claim_signup_slot(text) to service_role;
