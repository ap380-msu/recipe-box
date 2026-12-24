# Family Recipe Box

A small website with our family recipes, drawn like old index cards. Plain HTML, CSS and JavaScript: no build step.

## Where the recipes come from

1. A Google Sheet, when `config.js` has its links. The sheet has two tabs, **Recipes** and **Notes**, each published to the web as CSV.
2. Otherwise, `data/recipes.json`, the backup copy in this repo.

If the sheet can't be reached, the site falls back to the backup copy.

## The Google Sheet

Start from the files in `sheet/` (File > Import > Upload, one per tab).

**Recipes tab**, one row per recipe:

| Column | What goes in it |
| --- | --- |
| id | Short name for the web address, like `chex-mix`. Leave empty to make one from the title. |
| title | Recipe name |
| blurb | Short description for the list, 60 letters at most |
| source, source_url | Where it came from, and a link (https only) |
| added | Date added, like 2026-12-24 |
| oven, time, serves, makes | Short facts shown under the title |
| ingredients | One per line in the cell, written `amount \| item` |
| steps | One step per line in the cell |
| card_note | Anything to know about the card itself |
| extra_title, extra_ingredients, extra_steps | An optional second part, like a double batch |

To put a line break inside a cell: Ctrl+Enter (Cmd+Enter on a Mac).

**Notes tab** is where the Google Form writes its answers. Columns: Timestamp, Recipe, When you cooked it, How it went, Your name. A note is shown on a recipe when its Recipe answer matches the recipe's title or id.

## The Google Form

Questions, in this order:

1. **Recipe** (dropdown, required): the recipe titles, spelled as in the Recipes tab
2. **When you cooked it** (date, with time turned on)
3. **How it went** (paragraph, required)
4. **Your name** (short answer)

In the form's Responses tab, link it to the sheet and rename the answers tab to **Notes**. Then get a pre-filled link (three dots > Get pre-filled link, pick any recipe, Get link): the `entry.` number before the recipe name is `formRecipeField` in `config.js`.

## Turning on the sheet

In the sheet: File > Share > Publish to web. Publish the **Recipes** tab as CSV and copy the link into `recipesCsv`; do the same for the **Notes** tab and `notesCsv`. Put the form's `/viewform` link in `formUrl`. Published links are public, so keep only recipes and cooking notes in that sheet.

Google refreshes published CSV every few minutes, so a new note can take a little while to show.
