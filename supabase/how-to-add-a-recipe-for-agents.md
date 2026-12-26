# Adding a recipe to the family Recipe Box (guide for an AI agent)

You are helping someone add a recipe to our family Recipe Box at https://recipes.torchwire.org/ (the old address, https://ap380-msu.github.io/recipe-box/, still works during the move)

Recipes live in a database. You can't add a recipe straight to the box, but you can **suggest** one with a single web request and no sign-in. A family member then approves it on the site, and it shows up in the recipe list.

## What to collect

Only **name**, **ingredients** and **steps** are required. Fill in anything else they give you and leave the rest out. Don't invent amounts, temperatures or times. If part of a recipe card photo is hard to read, ask, or say which part was unclear in **card_note**.

| Field | What goes in it |
|---|---|
| name | Required. The recipe's title |
| blurb | Short description, 60 characters at most |
| category | Exactly one of: `Breakfast`, `Breads`, `Mains`, `Sides`, `Snacks & Appetizers`, `Desserts`, `Drinks` |
| source | Where it came from: "Grandma's card", a cookbook, a website name |
| source_url | A web address, if it came from one |
| oven, time, serves, makes | Short facts, like `350°F`, `45 min`, `6`, `3 dozen` |
| ingredients | Required. One per line, written `amount \| item`, like `2 cups \| flour` |
| steps | Required. One step per line, no numbers needed |
| card_note | Any tip or note for the recipe card |
| batch_title, batch_ingredients, batch_steps | Only for a second version, like a double batch |

## How to send it

Before you send, show the person the recipe as you'll send it and get their OK.

Send one HTTP POST with a JSON body:

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  "https://cehitaajgyozdptczksr.supabase.co/rest/v1/submissions" \
  -H "apikey: sb_publishable_XNbFY-RGLOJD0oL1NLixLA_ILhHyWeK" \
  -H "Content-Type: application/json" \
  -H "Prefer: return=minimal" \
  -d '{"submitted_by": "Your name or your app", "recipe": {"name": "Aunt Ruth'"'"'s Banana Bread", "category": "Breads", "ingredients": "3 | ripe bananas\n2 cups | flour", "steps": "Heat the oven to 350°F.\nMix and bake 60 minutes."}}'
```

A `201` answer means it was received. Tell the person it's waiting for a family member to approve it.

If you can't make web requests, give the person the recipe written out in the format above, and they can paste it into the site's **+ Add a recipe** page.
