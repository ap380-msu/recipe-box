-- Cool Rocks: the family's Torch Lake finds, in the same project as the Recipe Box.
-- Paste all of this into Supabase's SQL Editor and tap Run. Running it twice is safe.
-- It uses the same family list as the recipes, so everyone who can add recipes can add finds.

create table if not exists public.rocks (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'Petoskey stone' check (char_length(kind) between 1 and 40),
  nickname    text check (nickname is null or char_length(nickname) <= 60),
  found_by    text check (found_by is null or char_length(found_by) <= 60),
  found_on    date,
  place       text check (place is null or char_length(place) <= 80),
  size        text check (size is null or char_length(size) <= 30),
  note        text check (note is null or char_length(note) <= 2000),
  photos      jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 4),
  added_by    text default (auth.jwt() ->> 'email'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.rocks enable row level security;

drop policy if exists "anyone sees rocks"    on public.rocks;
drop policy if exists "family adds rocks"    on public.rocks;
drop policy if exists "family edits rocks"   on public.rocks;
drop policy if exists "family removes rocks" on public.rocks;
create policy "anyone sees rocks"    on public.rocks for select to anon, authenticated using (true);
create policy "family adds rocks"    on public.rocks for insert to authenticated with check (public.is_family());
create policy "family edits rocks"   on public.rocks for update to authenticated using (public.is_family()) with check (public.is_family());
create policy "family removes rocks" on public.rocks for delete to authenticated using (public.is_family());

grant select on public.rocks to anon, authenticated;
grant insert, update, delete on public.rocks to authenticated;
grant all on public.rocks to service_role;

-- Photos of finds: a public folder that only the family can add to, 10 MB per photo at most.
-- The page shrinks each photo and strips its hidden location details before it uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rock-photos', 'rock-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "family sees rock photos"     on storage.objects;
drop policy if exists "family adds rock photos"     on storage.objects;
drop policy if exists "family changes rock photos"  on storage.objects;
drop policy if exists "family removes rock photos"  on storage.objects;
-- Removing a photo needs the family to be able to see it in the folder list too.
create policy "family sees rock photos"    on storage.objects for select to authenticated using (bucket_id = 'rock-photos' and public.is_family());
create policy "family adds rock photos"    on storage.objects for insert to authenticated with check (bucket_id = 'rock-photos' and public.is_family());
create policy "family changes rock photos" on storage.objects for update to authenticated using (bucket_id = 'rock-photos' and public.is_family());
create policy "family removes rock photos" on storage.objects for delete to authenticated using (bucket_id = 'rock-photos' and public.is_family());
