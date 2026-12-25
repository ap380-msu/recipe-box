-- Family Recipe Box: people can ask to join the family list, and approvers say yes or no on the site.
-- Safe to run more than once. The first time, everyone already on the family list becomes an approver;
-- running it again changes nobody's approver status.

-- Approvers can add and remove family members. People added later can change recipes but don't approve others.
alter table public.family add column if not exists name text;
alter table public.family add column if not exists is_admin boolean not null default false;
alter table public.family add column if not exists added_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from public.family where is_admin) then update public.family set is_admin = true; end if;
end $$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.family
    where is_admin and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- One request per person: their sign-in email (taken from their sign-in, never typed) and their name.
create table if not exists public.join_requests (
  id         bigint generated always as identity primary key,
  email      text not null unique,
  name       text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.join_requests enable row level security;
drop policy if exists "people ask to join as themselves" on public.join_requests;
drop policy if exists "people see their own request" on public.join_requests;
drop policy if exists "approvers see requests" on public.join_requests;
create policy "people ask to join as themselves" on public.join_requests for insert to authenticated
  with check (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "people see their own request" on public.join_requests for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) or public.is_admin());
grant select, insert on public.join_requests to authenticated;
grant all on public.join_requests to service_role;
grant usage on all sequences in schema public to authenticated, service_role;

-- Approve, decline and remove go through these, which check that the caller is an approver.
create or replace function public.approve_join(request_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare r public.join_requests;
begin
  if not public.is_admin() then raise exception 'Only approvers can do this.'; end if;
  select * into r from public.join_requests where id = request_id;
  if not found then raise exception 'That request is gone.'; end if;
  insert into public.family (email, name) values (lower(r.email), r.name) on conflict (email) do nothing;
  delete from public.join_requests where id = request_id;
end $$;

create or replace function public.decline_join(request_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only approvers can do this.'; end if;
  delete from public.join_requests where id = request_id;
end $$;

create or replace function public.remove_member(member_email text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only approvers can do this.'; end if;
  if lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'You can''t remove yourself.'; end if;
  delete from public.family where lower(email) = lower(member_email);
end $$;

-- Make someone an approver, or take that away. There is always at least one approver left.
create or replace function public.set_approver(member_email text, make boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only approvers can do this.'; end if;
  perform 1 from public.family where is_admin for update;  -- two approvers changing each other at once can't leave nobody
  if not make and not exists (select 1 from public.family where is_admin and lower(email) <> lower(member_email)) then
    raise exception 'Someone has to stay an approver.';
  end if;
  update public.family set is_admin = make where lower(email) = lower(member_email);
  if not found then raise exception 'That person isn''t on the family list.'; end if;
end $$;

revoke execute on function public.approve_join(bigint), public.decline_join(bigint), public.remove_member(text), public.set_approver(text, boolean) from public, anon;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.approve_join(bigint), public.decline_join(bigint), public.remove_member(text), public.set_approver(text, boolean) to authenticated;

-- Approvers can see the whole family list (family members already could).
drop policy if exists "family sees family list" on public.family;
create policy "family sees family list" on public.family for select to authenticated using (public.is_family());

notify pgrst, 'reload schema';
