# Cool Rocks

The family's Torch Lake finds: Petoskey stones, Charlevoix stones, agates, beach glass and anything else worth keeping.

- Anyone with the link can look. People on the Recipe Box family list can add, change and remove finds.
- Sign-in is the same emailed code as the Recipe Box, and the same Supabase project, family list and approvers.
- Each find: up to 4 photos, what it is, a nickname, who found it, when, where, size and the story.
- Photos are shrunk to 1600 pixels on the phone before upload. Redrawing them drops the phone's hidden details, including where the photo was taken.
- Filters by kind and by finder. A find with no photo shows a drawn stone of its kind.
- Open the page with `?demo` at the end of the address to see made-up sample finds. Nothing is saved in that mode.

## Files

- `index.html`, `rocks.css`, `rocks.js`: the page. It uses only relative paths, so the folder can sit at any address.
- `config.js`: Supabase address and key (the same public ones as the Recipe Box), the list of kinds, and the links at the bottom.
- `img/`: the drawn Petoskey stone logo and the home screen icon.
- `../supabase/6-rocks.sql`: the table and photo folder. Run once in Supabase's SQL Editor (running it twice is safe).

## Setting it up

1. Supabase > SQL Editor > New query. Paste all of `supabase/6-rocks.sql` and tap Run.
2. Put the page where it will live (see the choice below) and open it. It says "No finds yet." when the table is ready.
3. If it lives at a new address, add that address in Supabase > Authentication > URL Configuration > Redirect URLs, so the sign-in email's link comes back to it. The emailed code works either way.
4. Each address keeps its own sign-in, so the family signs in once more on a new address.

Supabase's free plan has 1 GB of photo storage, shared with the recipe photos. At about 300 KB a photo, that is room for a few thousand.
