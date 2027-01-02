-- Family Recipe Box: adding recipes from a card photo or a link.
-- Safe to run more than once.

-- Recipes the recipe reader added are marked until someone checks them.
alter table public.recipes add column if not exists needs_check boolean not null default false;

-- One line per photo or link the reader handles, so the site can keep to a daily limit.
create table if not exists public.imports (
  id         bigint generated always as identity primary key,
  kind       text not null,                -- photo, link or pdf
  added_by   text,
  created_at timestamptz not null default now()
);
alter table public.imports enable row level security;
drop policy if exists "family logs imports" on public.imports;
drop policy if exists "family reads imports" on public.imports;
create policy "family logs imports"  on public.imports for insert to authenticated with check (public.is_family());
create policy "family reads imports" on public.imports for select to authenticated using (public.is_family());
grant select, insert on public.imports to authenticated;
grant all on public.imports to service_role;
grant usage on all sequences in schema public to authenticated, service_role;

notify pgrst, 'reload schema';
