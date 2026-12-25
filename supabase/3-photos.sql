-- Family Recipe Box: room for a scan of the original recipe card and a photo for any step.
-- Safe to run more than once. Photos go in the same recipe-photos folder, which only the family can add to.

alter table public.recipes add column if not exists card_photo_path text;                        -- the scanned recipe card
alter table public.recipes add column if not exists step_photos jsonb not null default '{}'::jsonb; -- step number (from 0) to photo file

-- The site and the GitHub Action already have permission on the whole recipes table, so the new columns need no new grants.
-- Make sure the database notices the new columns right away.
notify pgrst, 'reload schema';
