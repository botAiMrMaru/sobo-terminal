-- SOBO TERMINAL setup · Part 2 of 8 · Sign-up helpers
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid())
     and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create or replace function public.is_admin_listed() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

create or replace function public.audit(p_action text, p_target uuid, p_detail jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor, action, target, detail) values (auth.uid(), left(p_action, 60), p_target, coalesce(p_detail, '{}'::jsonb));
$$;
revoke all on function public.audit(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9+]', '', 'g'), '');
        v_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
begin
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then v_phone := null; end if;
  if v_name is not null and (char_length(v_name) not between 2 and 24 or v_name !~ '^[A-Za-z0-9 ._-]+$') then v_name := null; end if;
  insert into public.profiles (id, email, phone, display_name, accepted_terms_at)
  values (new.id, new.email, v_phone, v_name, case when (new.raw_user_meta_data ->> 'accepted_terms') = 'true' then now() end)
  on conflict (id) do nothing;
  insert into public.audit_log (actor, action, target, detail) values (new.id, 'signup', new.id, jsonb_build_object('email_domain', split_part(new.email, '@', 2)));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.guard_signups() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not (select signups_open from public.app_settings where id = 1) then
    raise exception 'Sign-ups are closed right now';
  end if;
  return new;
end $$;
drop trigger if exists guard_signups on auth.users;
create trigger guard_signups before insert on auth.users for each row execute function public.guard_signups();

insert into public.setup_parts (part, name) values (2, 'Sign-up helpers') on conflict (part) do update set name = excluded.name, applied_at = now();
