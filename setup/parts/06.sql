-- SOBO TERMINAL setup · Part 6 of 8 · Admin tools A
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create or replace function public.admin_stats() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  return json_build_object(
    'total', (select count(*) from public.profiles),
    'today', (select count(*) from public.profiles where created_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
    'd7', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'd30', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'active7', (select count(*) from public.profiles where last_seen >= now() - interval '7 days'),
    'confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'phones', (select count(*) from public.profiles where phone is not null),
    'phones_verified', (select count(*) from public.profiles where phone_verified),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'delete_requests', (select count(*) from public.profiles where delete_requested),
    'coins_total', (select coalesce(sum(coins), 0) from public.profiles),
    'by_day', (select coalesce(json_agg(x order by x.d), '[]'::json) from (
        select to_char(date_trunc('day', created_at at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') d, count(*) n
        from public.profiles where created_at >= now() - interval '30 days' group by 1) x));
end $$;

create or replace function public.admin_list_users(p_q text, p_limit int default 50, p_offset int default 0)
returns table (id uuid, email text, phone text, phone_verified boolean, display_name text, status text, coins bigint,
               level int, delete_requested boolean, email_confirmed boolean, created_at timestamptz, last_seen timestamptz, is_admin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  return query
    select p.id, p.email, p.phone, p.phone_verified, p.display_name, p.status, p.coins, p.level, p.delete_requested,
           (u.email_confirmed_at is not null), p.created_at, p.last_seen, exists (select 1 from public.admins a where a.user_id = p.id)
    from public.profiles p join auth.users u on u.id = p.id
    where coalesce(p_q, '') = '' or p.email ilike '%' || p_q || '%' or coalesce(p.phone, '') ilike '%' || p_q || '%'
       or coalesce(p.display_name, '') ilike '%' || p_q || '%' or p.id::text = p_q
    order by p.created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_set_status(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  if p_status not in ('active','suspended') then raise exception 'bad status'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend yourself'; end if;
  update public.profiles set status = p_status where id = p_user;
  update auth.users set banned_until = case when p_status = 'suspended' then 'infinity'::timestamptz else null end where id = p_user;
  if p_status = 'suspended' then delete from auth.sessions where user_id = p_user; end if;
  perform public.audit('admin_' || p_status, p_user, '{}'::jsonb);
end $$;

create or replace function public.admin_delete_user(p_user uuid, p_confirm text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_email text;
begin
  if not public.is_admin() then raise exception 'admin only (2FA required)'; end if;
  if p_user = auth.uid() then raise exception 'You cannot delete yourself'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Remove admin role first'; end if;
  select email into v_email from public.profiles where id = p_user;
  if v_email is null or lower(p_confirm) <> lower(v_email) then raise exception 'Type the user email to confirm'; end if;
  perform public.audit('admin_delete', p_user, jsonb_build_object('email_domain', split_part(v_email, '@', 2)));
  delete from auth.users where id = p_user;
end $$;

insert into public.setup_parts (part, name) values (6, 'Admin tools A') on conflict (part) do update set name = excluded.name, applied_at = now();
