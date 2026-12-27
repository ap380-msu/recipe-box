// Settings for the Cool Rocks page.
// The page uses the same Supabase project as the Recipe Box, so the same family list and sign-in work here.
// Leave supabaseKey as "" (or open the page with ?demo in the address) to see it with made-up sample finds.
window.COOL_ROCKS_CONFIG = {
  supabaseUrl: "https://cehitaajgyozdptczksr.supabase.co",   // Project URL
  supabaseKey: "sb_publishable_XNbFY-RGLOJD0oL1NLixLA_ILhHyWeK",   // publishable key (meant to be public)

  // The kinds of finds, in the order the filters show them. Add or rename freely; old finds keep their kind.
  kinds: ["Petoskey stone", "Charlevoix stone", "Favosite", "Fossil", "Agate", "Puddingstone", "Beach glass", "Other"],

  // Links at the bottom of the page.
  links: [
    { label: "Recipe Box", url: "https://recipes.torchwire.org/" }
  ]
};
