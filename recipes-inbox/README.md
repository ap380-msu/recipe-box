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
