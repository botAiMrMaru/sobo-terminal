-- SOBO TERMINAL setup · Part 5 of 8 · Board and settings
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create or replace function public.get_leaderboard() returns table (name text, coins bigint, level int)
language sql stable security definer set search_path = public as $$
  select coalesce(display_name, 'Player ' || left(id::text, 4)), coins, level
  from public.profiles where status = 'active' order by coins desc limit 25;
$$;

create or replace function public.request_account_deletion() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set delete_requested = true where id = auth.uid();
  perform public.audit('delete_requested', auth.uid(), '{}'::jsonb);
end $$;

create or replace function public.log_event(p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_action not in ('sign_in','sign_out','preview') then return; end if;
  perform public.audit(p_action, auth.uid(), '{}'::jsonb);
end $$;

create or replace function public.public_settings() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('free_launch', free_launch, 'signups_open', signups_open) from public.app_settings where id = 1;
$$;

insert into public.setup_parts (part, name) values (5, 'Board and settings') on conflict (part) do update set name = excluded.name, applied_at = now();
