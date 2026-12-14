-- charge_llm_request() was callable by any signed-in user. That was harmless (it only charged the
-- caller), but the browser never needs it. Now only the Edge Functions call it, with the secret key,
-- passing the user id they have already verified from the caller's token.

drop function public.charge_llm_request();

create function public.charge_llm_request(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget integer;
  v_requests integer;
begin
  -- 150 requests per allowed GD (a 15-minute GD uses about 45-70) plus 20 spare: 470 a day at the default limit of 3.
  select p.daily_gd_limit * 150 + 20 into v_budget from public.profiles p where p.id = p_user_id;
  if v_budget is null then
    return false;
  end if;

  insert into public.llm_usage as u (user_id, day, requests)
  values (p_user_id, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set requests = u.requests + 1
  returning u.requests into v_requests;

  return v_requests <= v_budget;
end;
$$;

revoke execute on function public.charge_llm_request(uuid) from public, anon, authenticated;
grant execute on function public.charge_llm_request(uuid) to service_role;
