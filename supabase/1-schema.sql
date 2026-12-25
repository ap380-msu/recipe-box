-- Family Recipe Box: tables, security rules and photo storage.
-- Paste all of this into Supabase's SQL Editor and tap Run. Running it twice is safe.

-- Who may change things: the family's email addresses (added in 2-data.sql).
create table if not exists public.family (
  email text primary key
);

-- True when the signed-in person's email is on the family list.
create or replace function public.is_family()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.family
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create table if not exists public.recipes (
  id                text primary key,            -- short name used in the web address, like chex-mix
  name              text not null,
  blurb             text check (blurb is null or char_length(blurb) <= 60),
  category          text check (category is null or category in
                      ('Breakfast', 'Breads', 'Mains', 'Sides', 'Snacks & Appetizers', 'Desserts', 'Drinks')),
  source            text,
  source_url        text,
  oven              text,
  time              text,
  serves            text,
  makes             text,
  ingredients       text not null default '',    -- one per line, written "amount | item"
  steps             text not null default '',    -- one step per line
  card_note         text,
  batch_title       text,
  batch_ingredients text,
  batch_steps       text,
  photo_path        text,                        -- file in the recipe-photos storage folder
  card_photo_path   text,                        -- scan of the original recipe card
  step_photos       jsonb not null default '{}'::jsonb, -- step number (from 0) to photo file
  added_by          text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.notes (
  id         bigint generated always as identity primary key,
  recipe_id  text not null references public.recipes (id) on delete cascade on update cascade,
  note       text not null,
  cooked_at  timestamptz,
  name       text,
  added_by   text,
  created_at timestamptz not null default now()
);

-- Recipes sent in by someone who isn't signed in, waiting for a family member to approve.
create table if not exists public.submissions (
  id           bigint generated always as identity primary key,
  recipe       jsonb not null check (pg_column_size(recipe) < 30000),
  submitted_by text,
  created_at   timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- Security rules: anyone can read; only the family can change things; anyone can suggest a recipe.
alter table public.family      enable row level security;
alter table public.recipes     enable row level security;
alter table public.notes       enable row level security;
alter table public.submissions enable row level security;

drop policy if exists "anyone reads recipes" on public.recipes;
drop policy if exists "family adds recipes" on public.recipes;
drop policy if exists "family edits recipes" on public.recipes;
drop policy if exists "family deletes recipes" on public.recipes;
create policy "anyone reads recipes"   on public.recipes for select to anon, authenticated using (true);
create policy "family adds recipes"    on public.recipes for insert to authenticated with check (public.is_family());
create policy "family edits recipes"   on public.recipes for update to authenticated using (public.is_family()) with check (public.is_family());
create policy "family deletes recipes" on public.recipes for delete to authenticated using (public.is_family());

drop policy if exists "anyone reads notes" on public.notes;
drop policy if exists "family adds notes" on public.notes;
drop policy if exists "family edits notes" on public.notes;
drop policy if exists "family deletes notes" on public.notes;
create policy "anyone reads notes"   on public.notes for select to anon, authenticated using (true);
create policy "family adds notes"    on public.notes for insert to authenticated with check (public.is_family());
create policy "family edits notes"   on public.notes for update to authenticated using (public.is_family()) with check (public.is_family());
create policy "family deletes notes" on public.notes for delete to authenticated using (public.is_family());

drop policy if exists "anyone suggests" on public.submissions;
drop policy if exists "family reads suggestions" on public.submissions;
drop policy if exists "family clears suggestions" on public.submissions;
create policy "anyone suggests"           on public.submissions for insert to anon, authenticated with check (true);
create policy "family reads suggestions"  on public.submissions for select to authenticated using (public.is_family());
create policy "family clears suggestions" on public.submissions for delete to authenticated using (public.is_family());

drop policy if exists "family sees family list" on public.family;
create policy "family sees family list" on public.family for select to authenticated using (public.is_family());

grant usage on schema public to anon, authenticated;
grant select on public.recipes, public.notes to anon, authenticated;
grant insert, update, delete on public.recipes, public.notes to authenticated;
grant insert on public.submissions to anon, authenticated;
grant select, delete on public.submissions to authenticated;
grant select on public.family to authenticated;
grant usage on all sequences in schema public to anon, authenticated;
grant execute on function public.is_family() to anon, authenticated;
-- The secret key (service_role) is how Duet adds recipes through the GitHub Action.
grant all on public.recipes, public.notes, public.submissions, public.family to service_role;
grant usage on all sequences in schema public to service_role;

-- Photos: a public folder that only the family can add to, 10 MB per photo at most.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "family adds photos" on storage.objects;
drop policy if exists "family changes photos" on storage.objects;
drop policy if exists "family deletes photos" on storage.objects;
create policy "family adds photos"    on storage.objects for insert to authenticated with check (bucket_id = 'recipe-photos' and public.is_family());
create policy "family changes photos" on storage.objects for update to authenticated using (bucket_id = 'recipe-photos' and public.is_family());
create policy "family deletes photos" on storage.objects for delete to authenticated using (bucket_id = 'recipe-photos' and public.is_family());
