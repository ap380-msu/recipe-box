// Where the site gets its recipes and cooking notes.
// Leave a value as "" and the site uses data/recipes.json instead.
window.RECIPE_BOX_CONFIG = {
  // Google Sheet > File > Share > Publish to web > pick the "Recipes" tab > Comma-separated values (.csv). Paste the link here.
  recipesCsv: "",
  // Same steps, but pick the "Notes" tab (the tab the Google Form writes its answers to).
  notesCsv: "",
  // The Google Form's link, ending in /viewform.
  formUrl: "",
  // The form's "Recipe" question id, like "entry.123456789" (Form > three dots > Get pre-filled link).
  formRecipeField: ""
};
