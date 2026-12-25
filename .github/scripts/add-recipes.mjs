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

// Photos: a file can name photos kept in recipes-inbox/photos/ as card_photo, dish_photo, and step_photos
// ({"3": "recipes-inbox/photos/x.jpg"} puts a photo on step 3). A file with an id and photos but no name only adds the photos.
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const upload = async (id, kind, file) => {
  if (!/^recipes-inbox\/photos\/[A-Za-z0-9._-]+$/.test(file)) throw new Error(file + ": photos must be in recipes-inbox/photos/");
  const ext = file.split(".").pop().toLowerCase(); const type = TYPES[ext]; if (!type) throw new Error(file + ": use a jpg, png or webp photo");
  const body = readFileSync(file); if (body.length > 10 * 1024 * 1024) throw new Error(file + ": larger than 10 MB");
  const path = `${slug(id)}/${kind}-${Date.now()}.${ext === "jpeg" ? "jpg" : ext}`;
  const res = await fetch(`${url}/storage/v1/object/recipe-photos/${path}`, { method: "POST", headers: { apikey: key, "Content-Type": type, "x-upsert": "true" }, body });
  if (!res.ok) throw new Error(file + ": upload failed " + res.status + " " + (await res.text()));
  return path;
};
const photoColumns = async (id, src) => {
  const out = {};
  if (src.card_photo) out.card_photo_path = await upload(id, "card", src.card_photo);
  if (src.dish_photo) out.photo_path = await upload(id, "dish", src.dish_photo);
  if (src.step_photos && typeof src.step_photos === "object") {
    const cur = await (await fetch(`${url}/rest/v1/recipes?id=eq.${encodeURIComponent(id)}&select=step_photos`, { headers: { apikey: key } })).json();
    const sp = { ...((cur[0] || {}).step_photos || {}) };
    for (const [n, f] of Object.entries(src.step_photos)) { const i = parseInt(n, 10) - 1; if (i >= 0) sp[i] = await upload(id, "step" + (i + 1), f); }
    out.step_photos = sp;
  }
  return out;
};

let failed = 0;
for (const file of files) {
  const src = JSON.parse(readFileSync(file, "utf8"));
  if (!src.name && src.id) {
    try {
      const cols = await photoColumns(src.id, src);
      if (!Object.keys(cols).length) { console.error(file + ": needs a name, or photos to add"); failed++; continue; }
      const res = await fetch(`${url}/rest/v1/recipes?id=eq.${encodeURIComponent(src.id)}`, {
        method: "PATCH", headers: { apikey: key, "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(cols) });
      const got = res.ok ? await res.json() : null;
      if (res.ok && got.length) console.log("Added photos to " + src.id + ": " + Object.keys(cols).join(", "));
      else { console.error(file + ": " + (res.ok ? "no recipe with id " + src.id : res.status + " " + (await res.text()))); failed++; }
    } catch (e) { console.error(e.message); failed++; }
    continue;
  }
  const row = { id: src.id || slug(src.name), added_by: src.added_by || "Duet" };
  for (const k of KEYS) { const v = text(src[k]).trim(); row[k] = v || null; }
  row.ingredients = row.ingredients || ""; row.steps = row.steps || "";
  if (row.blurb) row.blurb = row.blurb.slice(0, 60);
  if (row.category && !CATS.includes(row.category)) row.category = null;
  if (!row.name || !row.id) { console.error(file + ": needs a name"); failed++; continue; }
  try { Object.assign(row, await photoColumns(row.id, src)); } catch (e) { console.error(e.message); failed++; continue; }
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
