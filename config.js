// Where the site gets its recipes and cooking notes.
// Leave a value as "" and the site uses data/recipes.json instead.
window.RECIPE_BOX_CONFIG = {
  // Google Sheet > File > Share > Publish to web > pick the "Recipes" tab > Comma-separated values (.csv). Paste the link here.
  recipesCsv: "",
  // Same steps for the note tabs. One link, or a list like ["Notes tab link", "Form Responses 1 tab link"]; a list is merged.
  notesCsv: "",
  // The Google Form's link, ending in /viewform.
  formUrl: "https://docs.google.com/forms/d/e/1FAIpQLSd-DEj2RcyCROYOpDnm2_x4NGk0ZB9k4If9axH3uEBG1MJW4A/viewform",
  // The form's "Recipe" question id, like "entry.123456789" (Form > three dots > Get pre-filled link).
  formRecipeField: ""
};
