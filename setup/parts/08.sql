-- SOBO TERMINAL setup · Part 8 of 8 · Permissions
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

revoke all on all functions in schema public from public, anon;
grant execute on function public.setup_progress(), public.public_settings(), public.is_admin() to anon, authenticated;
grant execute on function public.me(), public.update_my_profile(text, text), public.member_feed_key(), public.sync_play(bigint, bigint, int),
  public.claim_coin_adjust(), public.get_leaderboard(), public.request_account_deletion(), public.log_event(text),
  public.is_admin(), public.is_admin_listed(), public.admin_stats(), public.admin_list_users(text, int, int), public.admin_set_status(uuid, text),
  public.admin_delete_user(uuid, text), public.admin_set_coins(uuid, bigint, text), public.admin_set_phone_verified(uuid, boolean),
  public.admin_settings(), public.admin_update_settings(text, boolean, boolean), public.admin_post_announcement(text, text),
  public.admin_toggle_announcement(bigint, boolean) to authenticated;
revoke all on public.profiles, public.admins, public.audit_log, public.app_settings from anon;
revoke insert, update, delete on public.profiles, public.admins, public.audit_log, public.app_settings from authenticated;
grant select on public.profiles, public.admins, public.audit_log to authenticated;
grant select on public.announcements to anon, authenticated;
grant insert, update, delete on public.announcements to authenticated;
grant select on public.setup_parts to anon, authenticated;
grant execute on function public.setup_progress() to anon, authenticated;

insert into public.setup_parts (part, name) values (8, 'Permissions') on conflict (part) do update set name = excluded.name, applied_at = now();
