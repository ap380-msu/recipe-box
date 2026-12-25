# Recipes inbox

A recipe saved here as a `.json` file on the main branch is copied into the family database by the "Add recipes to the database" GitHub Action. Duet uses this to add recipes.

```json
{
  "name": "Aunt Ruth's Banana Bread",
  "category": "Breads",
  "blurb": "Moist loaf from Aunt Ruth's card",
  "source": "Aunt Ruth's recipe card",
  "ingredients": ["3 | ripe bananas", "2 cups | flour"],
  "steps": ["Heat the oven to 350°F.", "Mix and bake 60 minutes."]
}
```

Ingredients and steps can be lists or text with one per line. Category is one of Breakfast, Breads, Mains, Sides, Snacks & Appetizers, Desserts, Drinks. A file with the `id` of an existing recipe replaces that recipe's details.

## Photos

Put photos in `recipes-inbox/photos/` (jpg, png or webp, 10 MB at most) and name them in the recipe file: `card_photo` for a scan of the original card, `dish_photo` for the finished dish, and `step_photos` for steps, numbered from 1. A file with just an `id` and photos adds the photos to that recipe and changes nothing else:

```json
{ "id": "grandma-peterson-oatmeal-cookies", "card_photo": "recipes-inbox/photos/grandma-peterson-oatmeal-cookies-card.jpg" }
```

Photos in this folder are public, like the rest of the repo and the site.
