// Reads recipe files in recipes-inbox/ and adds them to the Supabase recipes table.
// A file with the same id as an existing recipe replaces that recipe's details.
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";

const key = process.env.SUPABASE_SECRET_KEY;
const url = (readFileSync("config.js", "utf8").match(/supabaseUrl:\s*"([^"]+)"/) || [])[1];
if (!key || !url) { console.error("Missing SUPABASE_SECRET_KEY secret or supabaseUrl in config.js"); process.exit(1); }

// Check the key with a read that changes nothing, so a bad key shows up even when there's nothing to add.
{
  const res = await fetch(`${url}/rest/v1/recipes?select=id&limit=1`, { headers: { apikey: key } });
  if (!res.ok) { console.error("The secret key didn't work: " + res.status + " " + (await res.text())); process.exit(1); }
  console.log("Secret key works.");
}

const CATS = ["Breakfast", "Breads", "Mains", "Sides", "Snacks & Appetizers", "Desserts", "Drinks"];
const KEYS = ["name", "blurb", "category", "source", "source_url", "oven", "time", "serves", "makes", "ingredients", "steps", "card_note", "batch_title", "batch_ingredients", "batch_steps"];
const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const text = v => Array.isArray(v) ? v.map(x => Array.isArray(x) ? x.join(" | ") : String(x)).join("\n") : (v == null ? "" : String(v));

const files = process.env.ALL === "true"
  ? readdirSync("recipes-inbox").filter(f => f.endsWith(".json")).map(f => "recipes-inbox/" + f)
  : execSync("git diff --name-only --diff-filter=AM HEAD~1 HEAD -- 'recipes-inbox/*.json'").toString().split("\n").filter(Boolean);

let failed = 0;
for (const file of files) {
  const src = JSON.parse(readFileSync(file, "utf8"));
  const row = { id: src.id || slug(src.name), added_by: src.added_by || "Duet" };
  for (const k of KEYS) { const v = text(src[k]).trim(); row[k] = v || null; }
  row.ingredients = row.ingredients || ""; row.steps = row.steps || "";
  if (row.blurb) row.blurb = row.blurb.slice(0, 60);
  if (row.category && !CATS.includes(row.category)) row.category = null;
  if (!row.name || !row.id) { console.error(file + ": needs a name"); failed++; continue; }
  const res = await fetch(`${url}/rest/v1/recipes?on_conflict=id`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
  if (res.ok) console.log("Added " + row.name + " (" + row.id + ")");
  else { console.error(file + ": " + res.status + " " + (await res.text())); failed++; }
}
if (!files.length) console.log("No new recipe files.");
process.exit(failed ? 1 : 0);
