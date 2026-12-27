-- Torchwire accounts: usernames and passwords for the family pages (torchwire.org, Cool Rocks, Recipe Box).
-- Paste all of this into Supabase's SQL Editor and tap Run. Running it twice is safe.
--
-- Everyone keeps the account they already have. Passwords are kept by Supabase's own sign-in system;
-- this file only adds usernames, and the lookup that lets someone sign in with a username instead of an email.
-- Who is family (and who approves) stays exactly as before, in public.family.

-- One username per account. Lowercase letters, numbers, dots, dashes and underscores, 3 to 30 long.
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "people see their own username" on public.profiles;
create policy "people see their own username" on public.profiles for select to authenticated
  using (user_id = auth.uid());
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- Pick or change your own username. Goes through here so a taken name gets a clear message.
create or replace function public.set_my_username(new_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := lower(trim(coalesce(new_name, '')));
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if n !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'Usernames are 3 to 30 letters or numbers, and can have . - or _ after the first one.';
  end if;
  if exists (select 1 from public.profiles where username = n and user_id <> auth.uid()) then
    raise exception 'That username is taken.';
  end if;
  insert into public.profiles (user_id, username) values (auth.uid(), n)
    on conflict (user_id) do update set username = excluded.username, updated_at = now();
  return n;
end $$;
revoke all on function public.set_my_username(text) from public, anon;
grant execute on function public.set_my_username(text) to authenticated;

-- Failed username sign-ins, so nobody can guess passwords over and over.
create table if not exists public.login_failures (
  username text not null,
  at       timestamptz not null default now()
);
create index if not exists login_failures_by_name on public.login_failures (username, at);
alter table public.login_failures enable row level security;   -- no policies: only the sign-in function sees it
grant all on public.login_failures to service_role;

-- These four are only for the password-login function (it uses the service key). The site can't call them,
-- so nobody can look up a family member's email from a username.
create or replace function public.login_email_for(p_username text)
returns text language sql stable security definer set search_path = public, auth as $$
  select u.email::text from public.profiles p join auth.users u on u.id = p.user_id
  where p.username = lower(trim(p_username));
$$;

-- True while this username has fewer than 5 misses in 15 minutes, and everyone together fewer than 50.
create or replace function public.login_allowed(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select (select count(*) from public.login_failures where username = lower(trim(p_username)) and at > now() - interval '15 minutes') < 5
     and (select count(*) from public.login_failures where at > now() - interval '15 minutes') < 50;
$$;

create or replace function public.login_failed(p_username text)
returns void language sql security definer set search_path = public as $$
  delete from public.login_failures where at < now() - interval '1 day';
  insert into public.login_failures (username) values (left(lower(trim(p_username)), 60));
$$;

create or replace function public.login_worked(p_username text)
returns void language sql security definer set search_path = public as $$
  delete from public.login_failures where username = lower(trim(p_username));
$$;

revoke all on function public.login_email_for(text) from public, anon, authenticated;
revoke all on function public.login_allowed(text)   from public, anon, authenticated;
revoke all on function public.login_failed(text)    from public, anon, authenticated;
revoke all on function public.login_worked(text)    from public, anon, authenticated;
grant execute on function public.login_email_for(text) to service_role;
grant execute on function public.login_allowed(text)   to service_role;
grant execute on function public.login_failed(text)    to service_role;
grant execute on function public.login_worked(text)    to service_role;
