// Where the site gets its recipes and cooking notes.
// Leave a value as "" and the site uses data/recipes.json instead.
window.RECIPE_BOX_CONFIG = {
  // Supabase, the family database. When both are filled in, the site reads and saves recipes and notes there,
  // and the Google Sheet below becomes a backup. Both values are meant to be public; the database's own rules protect it.
  supabaseUrl: "https://cehitaajgyozdptczksr.supabase.co",   // Project URL
  supabaseKey: "sb_publishable_XNbFY-RGLOJD0oL1NLixLA_ILhHyWeK",   // publishable key (meant to be public)

  // Google Sheet > File > Share > Publish to web > pick the "Recipes" tab > Comma-separated values (.csv). Paste the link here.
  // The Recipe Box sheet is published as a whole; each tab is picked by its gid (Recipes 0, Notes 1, Form Responses 1 1566245966, Form Responses 2 315161198).
  recipesCsv: [
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRA2busl4M4ouqE0d1KgdLyMFsQrWx7dPVc-vnRHwDh0_8XSkVh40tCkuZ7GPRIOjnQFGgNTJ1R-FQM/pub?single=true&output=csv&gid=0",
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRA2busl4M4ouqE0d1KgdLyMFsQrWx7dPVc-vnRHwDh0_8XSkVh40tCkuZ7GPRIOjnQFGgNTJ1R-FQM/pub?single=true&output=csv&gid=315161198"
  ],
  // Same steps for the note tabs. One link, or a list like ["Notes tab link", "Form Responses 1 tab link"]; a list is merged.
  notesCsv: [
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRA2busl4M4ouqE0d1KgdLyMFsQrWx7dPVc-vnRHwDh0_8XSkVh40tCkuZ7GPRIOjnQFGgNTJ1R-FQM/pub?single=true&output=csv&gid=1",
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRA2busl4M4ouqE0d1KgdLyMFsQrWx7dPVc-vnRHwDh0_8XSkVh40tCkuZ7GPRIOjnQFGgNTJ1R-FQM/pub?single=true&output=csv&gid=1566245966"
  ],
  // The Google Form's link, ending in /viewform.
  formUrl: "https://docs.google.com/forms/d/e/1FAIpQLSd-DEj2RcyCROYOpDnm2_x4NGk0ZB9k4If9axH3uEBG1MJW4A/viewform",
  // The recipe form ("New Recipe"). The site's Add a recipe page sends its answers here.
  recipeFormUrl: "https://docs.google.com/forms/d/e/1FAIpQLSf4Tb5gzzptZUF6Se_yMYe8OT269hGPdAmwzGrPSRFaJd1LAA",
  recipeFormFields: {
    name: "entry.2069364743", category: "entry.1557128827", blurb: "entry.914184594", source: "entry.565617077", source_url: "entry.1717299307",
    oven: "entry.1761530464", time: "entry.123604372", serves: "entry.697999563", makes: "entry.2049221921",
    ingredients: "entry.969304919", steps: "entry.865095441", card_note: "entry.108158636",
    extra_title: "entry.2131421118", extra_ingredients: "entry.1404479604", extra_steps: "entry.878529562"
  },
  // The notes form. Each recipe's card has its own note box that sends here, with the recipe filled in.
  notesFormUrl: "https://docs.google.com/forms/d/e/1FAIpQLSd-DEj2RcyCROYOpDnm2_x4NGk0ZB9k4If9axH3uEBG1MJW4A",
  notesFormFields: { recipe: "entry.699707272", note: "entry.1964306428", name: "entry.742664144" },
  // Recipe categories, in the order the site shows them. Spell them the same in the sheet and the form.
  categories: ["Breakfast", "Breads", "Mains", "Sides", "Snacks & Appetizers", "Desserts", "Drinks"],
  // The form's "Recipe" question id, like "entry.123456789" (Form > three dots > Get pre-filled link).
  formRecipeField: ""
};
