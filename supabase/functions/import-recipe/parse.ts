// Reading recipes from web pages without AI. Most recipe sites put a standard recipe block
// (schema.org "Recipe", as JSON-LD) in the page for search engines; this turns that block
// into the recipe box's own fields. Pure functions, so they can be tested outside Supabase.

export const CATS = ["Breakfast", "Breads", "Mains", "Sides", "Snacks & Appetizers", "Desserts", "Drinks"];

export type Recipe = {
  name: string;
  blurb: string | null;
  category: string | null;
  oven: string | null;
  time: string | null;
  serves: string | null;
  makes: string | null;
  ingredients: { amount: string; item: string }[];
  steps: string[];
  card_note: string | null;
  batch_title: string | null;
  batch_ingredients: { amount: string; item: string }[];
  batch_steps: string[];
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", deg: "°", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
export const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+\d*);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const clean = (s: unknown) => decode(String(s ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

// All JSON-LD blocks in a page.
export const jsonLdBlocks = (html: string): unknown[] => {
  const out: unknown[] = [];
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) { try { out.push(JSON.parse(m[1].trim())); } catch { /* a broken block is skipped */ } }
  return out;
};

const isRecipe = (o: any) => o && typeof o === "object" && [].concat(o["@type"] ?? []).some((t: string) => String(t).toLowerCase() === "recipe");
export const findRecipe = (blocks: unknown[]): any => {
  const stack = [...blocks];
  while (stack.length) {
    const o: any = stack.shift();
    if (!o || typeof o !== "object") continue;
    if (Array.isArray(o)) { stack.push(...o); continue; }
    if (isRecipe(o)) return o;
    if (o["@graph"]) stack.push(o["@graph"]);
    if (o.mainEntity) stack.push(o.mainEntity);
  }
  return null;
};

// "PT1H25M" -> 85 minutes -> "1 hr 25 min"
export const minutes = (iso: unknown): number => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(String(iso ?? "").trim());
  return m ? (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0;
};
const showMinutes = (t: number) => [Math.floor(t / 60) ? Math.floor(t / 60) + " hr" : "", t % 60 ? (t % 60) + " min" : ""].filter(Boolean).join(" ");
export const duration = (iso: unknown): string => showMinutes(minutes(iso));

// "2 1/2 cups flour, sifted" -> { amount: "2 1/2 cups", item: "flour, sifted" }
const UNITS = "cups?|c\\.|tablespoons?|tbsps?\\.?|tbs\\.?|T\\.|teaspoons?|tsps?\\.?|t\\.|ounces?|oz\\.?|pounds?|lbs?\\.?|grams?|g|kilograms?|kg|milliliters?|ml|liters?|l|pints?|pt\\.?|quarts?|qt\\.?|gallons?|gal\\.?|sticks?|cloves?|cans?|packages?|pkgs?\\.?|pinch(?:es)?|dash(?:es)?|slices?|large|medium|small|whole|heaping|level";
const AMOUNT = new RegExp(`^((?:about |approximately )?(?:[\\d½¼¾⅓⅔⅛]+(?:[\\s-]*(?:\\d+/\\d+|[½¼¾⅓⅔⅛]))?(?:\\.\\d+)?|\\d+/\\d+)(?:\\s*(?:-|to|–)\\s*[\\d½¼¾⅓⅔⅛/.]+)?(?:\\s*\\([^)]*\\))?(?:\\s+(?:${UNITS})\\b\\.?)?)\\s+(.+)$`, "i");
export const splitIngredient = (line: string) => {
  const s = clean(line);
  const m = AMOUNT.exec(s);
  return m ? { amount: m[1].trim(), item: m[2].trim() } : { amount: "", item: s };
};

const stepsOf = (ins: unknown): string[] => {
  if (!ins) return [];
  if (typeof ins === "string") return clean(ins).split(/(?<=\.)\s+(?=[A-Z])|\n+/).map(x => x.trim()).filter(Boolean);
  if (Array.isArray(ins)) return ins.flatMap(stepsOf);
  const o: any = ins;
  if (o.itemListElement) return stepsOf(o.itemListElement);
  if (o.text) return [clean(o.text)].filter(Boolean);
  if (o.name) return [clean(o.name)].filter(Boolean);
  return [];
};

export const guessCategory = (r: any): string | null => {
  const words = [r.recipeCategory, r.recipeCuisine, r.keywords, r.name].flat().filter(Boolean).join(" ").toLowerCase();
  const rules: [string, RegExp][] = [
    ["Breakfast", /breakfast|brunch|pancake|waffle|granola|egg bake|french toast/],
    ["Desserts", /dessert|cookies?\b|\bcakes?\b|\bpies?\b|brownie|candy|fudge|pudding|\btarts?\b|cobbler|\bcrisp\b|gingersnap/],
    ["Breads", /bread|\brolls?\b|biscuit|muffin|popover|dough|loaf|scone|bagel|focaccia/],
    ["Drinks", /drink|beverage|cocktail|smoothie|punch\b|lemonade|coffee|tea\b/],
    ["Snacks & Appetizers", /snack|appetizer|starter|dip\b|party mix|chex/],
    ["Sides", /side dish|\bside\b|salad|vegetable/],
    ["Mains", /main|dinner|entree|entrée|chicken|beef|pork|pasta|soup|stew|casserole/],
  ];
  for (const [cat, re] of rules) if (re.test(words)) return cat;
  return null;
};

const ovenOf = (steps: string[]): string | null => {
  const m = steps.join(" ").match(/(\d{3})\s*°?\s*(?:degrees\s*)?F\b/i) || steps.join(" ").match(/(\d{3})\s*°/);
  return m ? `${m[1]}°F` : null;
};

const firstText = (v: unknown) => clean(Array.isArray(v) ? v[0] : v);

// The recipe block, in the recipe box's fields. Returns null if the block has no ingredients or steps.
export const fromSchema = (r: any): Recipe | null => {
  if (!r) return null;
  const ingredients = [].concat(r.recipeIngredient ?? r.ingredients ?? []).map((x: string) => splitIngredient(x)).filter(x => x.item);
  const steps = stepsOf(r.recipeInstructions);
  if (!ingredients.length || !steps.length) return null;
  const yieldText = [].concat(r.recipeYield ?? []).map(clean).filter(Boolean);
  const servesMatch = yieldText.find(y => /^\d+(\s*(-|to)\s*\d+)?(\s*servings?)?$/i.test(y));
  const total = duration(r.totalTime) || showMinutes(minutes(r.prepTime) + minutes(r.cookTime));
  const desc = clean(r.description);
  return {
    name: clean(r.name).slice(0, 120) || "Untitled recipe",
    blurb: desc ? (desc.length <= 60 ? desc : desc.slice(0, 57).replace(/\s+\S*$/, "") + "…") : null,
    category: guessCategory(r),
    oven: ovenOf(steps),
    time: total || null,
    serves: servesMatch ? servesMatch.replace(/\s*servings?/i, "") : null,
    makes: (yieldText.find(y => y !== servesMatch) || "").replace(/^makes\s+/i, "") || null,
    ingredients, steps,
    card_note: null, batch_title: null, batch_ingredients: [], batch_steps: [],
  };
};

// The page's visible text, for the AI fallback: scripts, styles and tags removed.
export const pageText = (html: string, max = 40000) => decode(html
  .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
  .replace(/<br\s*\/?>|<\/(p|li|h\d|div|tr)>/gi, "\n")
  .replace(/<[^>]+>/g, " "))
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max);

export const siteName = (url: string, html: string) => {
  const og = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i);
  if (og) return clean(og[1]).slice(0, 80);
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
};

export const slug = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "recipe";
export const lines = (list: { amount: string; item: string }[]) => list.map(x => x.amount ? `${x.amount} | ${x.item}` : x.item).join("\n");
