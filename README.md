# Family Recipe Box

A small website with our family recipes, drawn like old index cards. Plain HTML, CSS and JavaScript: no build step.

## Where the recipes come from

1. A Google Sheet, when `config.js` has its links. The sheet has two tabs, **Recipes** and **Notes**, each published to the web as CSV.
2. Otherwise, `data/recipes.json`, the backup copy in this repo.

If the sheet can't be reached, the site falls back to the backup copy.

## The Google Sheet

The family's sheet is called **Recipe Box** and has two tabs. The starter rows are also in `sheet/` (File > Import > Upload, one per tab).

**Recipes tab**, one row per recipe:

| Column | What goes in it |
| --- | --- |
| Name | Recipe name |
| Short description | Shown in the list, 60 letters at most |
| Source, Source link | Where it came from, and a link (https only) |
| Date added | Like 2026-12-24 |
| Oven, Time, Serves, Makes | Short facts shown under the name |
| Ingredients | One per line in the cell, written `amount \| item` |
| Steps | One step per line in the cell |
| Card note | Anything to know about the card itself |
| Batch title, Batch ingredients, Batch steps | An optional second part, like a double batch |
| ID | Short name for the web address, like `chex-mix`. Leave empty to make one from the name. |

The older short headers (title, blurb, source_url, added, card_note, extra_title, extra_ingredients, extra_steps, id) still work.

To put a line break inside a cell: Ctrl+Enter (Cmd+Enter on a Mac).

**Notes tab** holds the cooking notes: Timestamp (the date the note was added), Recipe, Note, Date cooked, Your name. A note shows on a recipe when its Recipe matches the recipe's name or ID.

## The Google Form

Make it from the sheet (Tools > Create a new form) so its answers land in the sheet. Questions, in this order:

1. **Recipe** (dropdown, required): the recipe names, spelled as in the Recipes tab
2. **Note** (paragraph, required)
3. **Date cooked** (date, with time turned on)
4. **Your name** (short answer)

Google puts the answers in a new tab, **Form Responses 1**. The site reads both note tabs and merges them, so nothing has to be moved: publish each tab and put both links in `notesCsv` as a list. A Recipe answer like "Chex Mix" matches the recipe "Homemade Chex Mix" (ID `chex-mix`). Then get a pre-filled link (three dots > Get pre-filled link, pick any recipe, Get link): the `entry.` number before the recipe name is `formRecipeField` in `config.js`.

## Adding recipes

- **In the sheet:** add a row to the Recipes tab.
- **With the recipe form:** its answers go to the **Form Responses 2** tab, which the site reads too. A recipe sent again with the same name replaces the earlier one on the site.
- **From an iPhone:** `scriptable/add-recipe.js` (on the `scriptable-widget` branch) shows a recipe card in the free Scriptable app and sends it to the recipe form.

## Turning on the sheet

In the sheet: File > Share > Publish to web. Publish the **Recipes** tab as CSV and copy the link into `recipesCsv`; do the same for the **Notes** and **Form Responses 1** tabs and put both links in `notesCsv`, like `["…", "…"]`. Put the form's `/viewform` link in `formUrl`. Published links are public, so keep only recipes and cooking notes in that sheet.

Google refreshes published CSV every few minutes, so a new note can take a little while to show.
