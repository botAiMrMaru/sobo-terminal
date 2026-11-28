-- SOBO TERMINAL setup · Part 7 of 8 · Admin tools B
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create or replace function public.admin_set_coins(p_user uuid, p_coins bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare cur bigint;
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  if p_coins < 0 or p_coins > 100000000 then raise exception 'Coins must be 0 to 100,000,000'; end if;
  select coins into cur from public.profiles where id = p_user for update;
  if cur is null then raise exception 'no such user'; end if;
  update public.profiles set coin_adjust = coin_adjust + (p_coins - cur), coins = p_coins, last_sync = now() where id = p_user;
  perform public.audit('admin_coins', p_user, jsonb_build_object('from', cur, 'to', p_coins, 'reason', left(coalesce(p_reason, ''), 120)));
end $$;

create or replace function public.admin_set_phone_verified(p_user uuid, p_verified boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  update public.profiles set phone_verified = p_verified where id = p_user and phone is not null;
  perform public.audit('admin_phone_verified', p_user, jsonb_build_object('verified', p_verified));
end $$;

create or replace function public.admin_settings() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  return (select json_build_object('member_key_set', member_feed_key is not null, 'free_launch', free_launch,
          'signups_open', signups_open, 'updated_at', updated_at) from public.app_settings where id = 1);
end $$;

create or replace function public.admin_update_settings(p_member_key text, p_free_launch boolean, p_signups_open boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  update public.app_settings set
    member_feed_key = case when p_member_key is null then member_feed_key when btrim(p_member_key) = '' then null else btrim(p_member_key) end,
    free_launch = coalesce(p_free_launch, free_launch), signups_open = coalesce(p_signups_open, signups_open), updated_at = now()
  where id = 1;
  perform public.audit('admin_settings', null, jsonb_build_object('member_key_changed', p_member_key is not null,
          'free_launch', p_free_launch, 'signups_open', p_signups_open));
end $$;

create or replace function public.admin_post_announcement(p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  insert into public.announcements (title, body, created_by) values (btrim(p_title), btrim(p_body), auth.uid());
  perform public.audit('admin_announce', null, jsonb_build_object('title', left(p_title, 80)));
end $$;

create or replace function public.admin_toggle_announcement(p_id bigint, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  update public.announcements set active = p_active where id = p_id;
  perform public.audit('admin_announce_toggle', null, jsonb_build_object('id', p_id, 'active', p_active));
end $$;

insert into public.setup_parts (part, name) values (7, 'Admin tools B') on conflict (part) do update set name = excluded.name, applied_at = now();
