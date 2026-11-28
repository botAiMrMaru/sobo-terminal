-- SOBO TERMINAL setup · Part 4 of 8 · Account tools
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create or replace function public.me() returns json
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.profiles set last_seen = now() where id = auth.uid() returning * into p;
  if p.id is null then raise exception 'no profile'; end if;
  return json_build_object('id', p.id, 'email', p.email, 'phone', p.phone, 'phone_verified', p.phone_verified,
    'display_name', p.display_name, 'status', p.status, 'coins', p.coins, 'xp', p.xp, 'level', p.level,
    'delete_requested', p.delete_requested, 'created_at', p.created_at,
    'email_confirmed', (select email_confirmed_at is not null from auth.users where id = auth.uid()),
    'is_admin', exists (select 1 from public.admins where user_id = auth.uid()));
end $$;

create or replace function public.update_my_profile(p_display_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
        v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Phone must look like +919876543210'; end if;
  if v_name is not null and (char_length(v_name) not between 2 and 24 or v_name !~ '^[A-Za-z0-9 ._-]+$') then raise exception 'Name: 2-24 letters, numbers, space . _ -'; end if;
  update public.profiles set display_name = v_name,
    phone_verified = case when phone is distinct from v_phone then false else phone_verified end,
    phone = v_phone where id = auth.uid();
  perform public.audit('profile_update', auth.uid(), '{}'::jsonb);
end $$;

create or replace function public.member_feed_key() returns text
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  select (u.email_confirmed_at is not null and p.status = 'active') into ok
    from auth.users u join public.profiles p on p.id = u.id where u.id = auth.uid();
  if not coalesce(ok, false) then return null; end if;
  return (select member_feed_key from public.app_settings where id = 1);
end $$;

create or replace function public.sync_play(p_coins bigint, p_xp bigint, p_level int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.profiles set
    coins = greatest(0, least(p_coins, 100000000)), xp = greatest(0, least(p_xp, 1000000000)),
    level = greatest(1, least(p_level, 1000)), last_sync = now()
  where id = auth.uid() and status = 'active' and (last_sync is null or last_sync < now() - interval '20 seconds');
end $$;

create or replace function public.claim_coin_adjust() returns bigint
language plpgsql security definer set search_path = public as $$
declare d bigint;
begin
  if auth.uid() is null then return 0; end if;
  select coin_adjust into d from public.profiles where id = auth.uid() for update;
  if coalesce(d, 0) <> 0 then update public.profiles set coin_adjust = 0 where id = auth.uid(); end if;
  return coalesce(d, 0);
end $$;

insert into public.setup_parts (part, name) values (4, 'Account tools') on conflict (part) do update set name = excluded.name, applied_at = now();
