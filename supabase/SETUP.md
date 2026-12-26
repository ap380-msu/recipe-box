# Setting up the family database (Supabase)

About 15 minutes, once. Nothing on the live site changes until the last step.

1. **Make the project.** Sign up at supabase.com (signing in with GitHub is fine). Create a new project named `recipe-box` on the free plan, in a US East region. It asks for a database password: save it somewhere safe and keep it to yourself.
2. **Build the tables.** In the project, open SQL Editor, paste all of `supabase/1-schema.sql`, and tap Run.
3. **Load the recipes.** Open a new query, paste all of `supabase/2-data.sql`, change the two example email addresses in its first lines to yours and your wife's, and tap Run. These two addresses are the only ones that can add, edit or delete.
4. **Turn on card and step photos.** Open a new query, paste all of `supabase/3-photos.sql`, and tap Run. It's safe to run again.
5. **Set the sign-in address.** In Authentication, open URL Configuration. Set Site URL to `https://recipes.torchwire.org/` and add the same address under Redirect URLs. While the site moves from its old address, also keep `https://ap380-msu.github.io/recipe-box/` under Redirect URLs.
6. **Send Claude two values** from Project Settings, API Keys (or Data API): the Project URL and the publishable key (older screens call it the anon key). Both are meant to be public. Claude puts them in `config.js` and switches the site over.
7. **Save the secret key in GitHub** so Claude can keep adding recipes. Copy the secret key (older screens call it service_role). In the recipe-box repo on GitHub, open Settings, Secrets and variables, Actions, and add a new repository secret named `SUPABASE_SECRET_KEY`. Don't send this key to anyone.

## After the switch

- Sign in from the top of the site with your email. Supabase sends a link; open it on the same phone or computer.
- Anyone can still read the site. Only the two family emails can change anything. Someone who isn't signed in can suggest a recipe, and it waits for your OK on the Add a recipe page.
- To add another family member later, run this in SQL Editor with their email: `insert into public.family (email) values ('name@example.com');`
- Free projects pause after a week with no activity. Opening the site counts.

## Adding recipes from a card photo or a link

The Add a recipe page can send a card photo or a recipe link to the recipe reader (`supabase/functions/import-recipe`), which uses Claude to read cards and pages that have no standard recipe block. Family only, at most 30 a day.

1. **Database.** In SQL Editor, run all of `supabase/4-import.sql`.
2. **Claude key.** In the Claude Console, make an API key (a workspace with a monthly spend limit is a good idea). In Supabase, open Edge Functions, then Secrets, and add a secret named `ANTHROPIC_API_KEY` with that key. Don't send this key to anyone.
3. **Deploy access.** In Supabase, open your account menu, Access Tokens, and generate a token. In the recipe-box repo on GitHub, add it as a repository secret named `SUPABASE_ACCESS_TOKEN`. The "Deploy the recipe reader" Action uses it to send the function to Supabase whenever it changes. This token can manage your whole Supabase account, so keep it only there.

## Letting new family members join

Run all of `supabase/5-join.sql` (running it again is safe). The first time, everyone already on the family list becomes an approver. Approvers can make other people approvers on the Family list page; there is always at least one approver left. Someone who signs in but isn't on the list sees an "Ask to join" box; approvers see "people asked to join" on the main page and approve or decline them on the Family list page. To add someone by hand instead, run:

```sql
insert into public.family (email) values (lower('their.email@example.com')) on conflict (email) do nothing;
```
