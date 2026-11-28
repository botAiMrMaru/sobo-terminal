-- SOBO TERMINAL setup · Part 3 of 8 · Privacy locks
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "admins self read" on public.admins;
create policy "admins self read" on public.admins for select to authenticated using (user_id = auth.uid());

drop policy if exists "announcements read" on public.announcements;
create policy "announcements read" on public.announcements for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "announcements admin write" on public.announcements;
create policy "announcements admin write" on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "audit admin read" on public.audit_log;
create policy "audit admin read" on public.audit_log for select to authenticated using (public.is_admin());

insert into public.setup_parts (part, name) values (3, 'Privacy locks') on conflict (part) do update set name = excluded.name, applied_at = now();
