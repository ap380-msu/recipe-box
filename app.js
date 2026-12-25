(() => {
const CFG = window.RECIPE_BOX_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const BLURB_MAX = 60;
let RECIPES = [], NOTES = [], fromSheet = false;

// ---------- Reading a published Google Sheet tab (CSV) ----------
const parseCsv = text => {
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(v => v.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
};
const lines = s => String(s || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);
// An ingredient line is "amount | item". A line with no "|" is shown as the item alone.
const ingLines = s => lines(s).map(l => { const i = l.indexOf("|"); return i < 0 ? ["", l] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const pick = (row, ...keys) => { for (const k of keys) { const hit = Object.keys(row).find(h => h === k || h.includes(k)); if (hit && row[hit]) return row[hit]; } return ""; };

// The Recipes tab can use plain headers (Name, Short description, ...) or the short ones (title, blurb, ...).
const COLS = {
  id: ["id"], title: ["name", "title"], blurb: ["short description", "blurb"], category: ["category"], source: ["source"], source_url: ["source link", "source_url"],
  added: ["date added", "added", "timestamp"], oven: ["oven"], time: ["time"], serves: ["serves"], makes: ["makes"],
  ingredients: ["ingredients"], steps: ["steps"], card_note: ["card note", "card_note"],
  extra_title: ["batch title", "extra_title"], extra_ingredients: ["batch ingredients", "extra_ingredients"], extra_steps: ["batch steps", "extra_steps"],
};
const col = (row, key) => { for (const h of COLS[key]) if (row[h]) return row[h]; return ""; };
const recipeFromRow = row => { const r = Object.fromEntries(Object.keys(COLS).map(k => [k, col(row, k)])); return {
  id: r.id || slug(r.title), title: r.title, blurb: r.blurb, category: r.category, source: r.source, source_url: r.source_url, added: toIsoDate(r.added),
  oven: r.oven, time: r.time, serves: r.serves, makes: r.makes, card_note: r.card_note,
  ingredients: ingLines(r.ingredients), steps: lines(r.steps),
  extra_title: r.extra_title, extra_ingredients: ingLines(r.extra_ingredients), extra_steps: lines(r.extra_steps),
}; };
const noteFromRow = r => ({
  recipe: pick(r, "recipe"), cooked: toIsoDateTime(pick(r, "when you cooked", "cooked")),
  added: toIsoDate(pick(r, "timestamp", "added")), name: pick(r, "your name", "name"), text: pick(r, "how it went", "note"),
});

// Sheets writes dates like 12/24/2026 11:00:00, or 2026-12-24 11:00. Turn both into 2026-12-24T11:00.
const toIsoDateTime = s => {
  s = String(s || "").trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(s))) return `${m[1]}-${p2(m[2])}-${p2(m[3])}` + (m[4] ? `T${p2(m[4])}:${m[5]}` : "");
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?/.exec(s))) {
    let h = m[4] ? +m[4] : null; if (h !== null && m[6]) { const pm = /p/i.test(m[6]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    return `${m[3]}-${p2(m[1])}-${p2(m[2])}` + (h !== null ? `T${p2(h)}:${m[5]}` : "");
  }
  return "";
};
const toIsoDate = s => toIsoDateTime(s).slice(0, 10);
const p2 = n => String(n).padStart(2, "0");

const dedupe = notes => { const seen = new Set(); return notes.filter(n => { const k = [slug(n.recipe), n.cooked, n.text].join("|"); if (seen.has(k)) return false; seen.add(k); return true; }); };
const fetchCsv = async url => { const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return parseCsv(await r.text()); };

const load = async () => {
  // Recipes come from the sheet's Recipes tab, or from data/recipes.json if that fails.
  // Notes come from every note tab that loads; the backup copy's notes are added only if a note tab failed.
  const noteUrls = [].concat(CFG.notesCsv || []).filter(Boolean);
  let backup = null; const getBackup = async () => backup || (backup = await (await fetch("data/recipes.json", { cache: "no-store" })).json());
  // recipesCsv can be one link or a list (the Recipes tab and the recipe form's answers tab).
  // If two rows share a name, the later one wins, so sending a recipe again through the form corrects it.
  const recipeUrls = [].concat(CFG.recipesCsv || []).filter(Boolean);
  const rSets = await Promise.all(recipeUrls.map(u => fetchCsv(u).catch(() => null)));
  const byId = new Map();
  const firstTab = rSets[0] ? rSets[0].map(recipeFromRow).filter(r => r.title) : [];
  // If the Recipes tab can't be read, start from the backup copy and still add recipes from the form.
  for (const r of (firstTab.length ? firstTab : ((await getBackup()).recipes || []))) byId.set(r.id, r);
  for (const set of rSets.slice(1)) for (const r of (set || []).map(recipeFromRow).filter(r => r.title)) byId.set(r.id, r);
  let recipes = [...byId.values()];
  const nSets = await Promise.all(noteUrls.map(u => fetchCsv(u).catch(() => null)));
  const sheetNotes = nSets.filter(Boolean).flat().map(noteFromRow).filter(n => n.text);
  if (recipes.length) fromSheet = true; else recipes = (await getBackup()).recipes || [];
  const allTabsLoaded = noteUrls.length && nSets.every(Boolean);
  RECIPES = recipes;
  NOTES = dedupe([...sheetNotes, ...(allTabsLoaded ? [] : ((await getBackup()).notes || []))]);
};

// ---------- Showing the recipes ----------
const loc = navigator.language || "en-US";
const thisYear = new Date().getFullYear();
const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); if (!m) return ""; const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.toLocaleDateString(loc, { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === thisYear ? undefined : "numeric" }); };
const clock = s => { const m = /T(\d{2}):(\d{2})/.exec(s || ""); return m ? new Date(2000, 0, 1, +m[1], +m[2]).toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit" }) : ""; };
// A note belongs to a recipe when its Recipe answer is the recipe's name or id. "Chex Mix" also matches "Homemade Chex Mix" (id chex-mix).
const notesOf = r => NOTES.filter(n => { const k = slug(n.recipe); return !!k && (k === slug(r.id) || k === slug(r.title)); })
  .sort((a, b) => String(b.cooked || b.added).localeCompare(String(a.cooked || a.added)));
const metaOf = r => { const c = notesOf(r).find(n => n.cooked)?.cooked, n = notesOf(r).length;
  return (c ? "Last cooked " + day(c) : "Not cooked yet") + (n ? " · " + n + (n === 1 ? " note" : " notes") : ""); };
const blurbOf = r => String(r.blurb || "").slice(0, BLURB_MAX);
const ingList = list => `<ul class="ing">${list.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join("")}</ul>`;
const stepList = list => `<ol class="steps">${list.map(s => `<li><span>${esc(s)}</span></li>`).join("")}</ol>`;
const safeUrl = u => /^https:\/\//i.test(u || "") ? u : "";
const formLink = r => {
  if (!safeUrl(CFG.formUrl)) return "";
  const u = new URL(CFG.formUrl);
  if (CFG.formRecipeField) { u.searchParams.set("usp", "pp_url"); u.searchParams.set(CFG.formRecipeField, r.title); }
  return u.toString();
};

// ---------- Categories ----------
const CATS = (CFG.categories && CFG.categories.length) ? CFG.categories : ["Breakfast", "Breads", "Mains", "Sides", "Snacks & Appetizers", "Desserts", "Drinks"];
const OTHER = "Other";
// A recipe's category, matched to the list without minding case; anything else is "Other".
const catOf = r => { const c = String(r.category || "").trim().toLowerCase(); return CATS.find(x => x.toLowerCase() === c) || (c ? r.category.trim() : OTHER); };
let CAT = "";
const catOrder = c => { const i = CATS.indexOf(c); return i < 0 ? (c === OTHER ? 999 : 998) : i; };

const itemHtml = r => `<a class="item" href="#${esc(r.id)}"><div class="tab">${esc(r.title.charAt(0).toUpperCase())}</div><div class="paper"><h2>${esc(r.title)}</h2><p class="meta">${esc(blurbOf(r)) || esc(metaOf(r))}</p></div></a>`;
const home = () => {
  document.title = "Family Recipe Box";
  $("count").textContent = RECIPES.length === 1 ? "1 recipe" : RECIPES.length + " recipes";
  const used = [...new Set(RECIPES.map(catOf))].sort((x, y) => catOrder(x) - catOrder(y));
  if (CAT && !used.includes(CAT)) CAT = "";
  $("cats").innerHTML = used.length > 1 ? ["", ...used].map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === CAT}">${esc(c || "All")}</button>`).join("") : "";
  $("cats").querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => { CAT = b.dataset.cat; home(); }));
  const byTitle = (x, y) => x.title.localeCompare(y.title);
  let html;
  if (!RECIPES.length) html = `<div class="item"><div class="tab">Empty</div><div class="paper"><h2>No recipes yet</h2></div></div>`;
  else if (CAT) html = RECIPES.filter(r => catOf(r) === CAT).sort(byTitle).map(itemHtml).join("");
  else if (used.length > 1) html = used.map(c => `<h2 class="group">${esc(c)}</h2>` + RECIPES.filter(r => catOf(r) === c).sort(byTitle).map(itemHtml).join("")).join("");
  else html = [...RECIPES].sort(byTitle).map(itemHtml).join("");
  $("list").innerHTML = html;
  $("tip").textContent = safeUrl(CFG.formUrl) ? "Cooked something? Open its card and add a cooking note." : "";
  $("addbtn").hidden = !canAdd();
};

const detail = r => {
  document.title = r.title + " · Family Recipe Box";
  $("dtab").textContent = r.title.charAt(0).toUpperCase();
  const facts = [["Oven", r.oven], ["Total time", r.time], ["Serves", r.serves], ["Makes", r.makes]].filter(x => x[1]);
  const catLine = catOf(r) !== OTHER ? esc(catOf(r)) + " · " : "";
  const src = r.source ? "From " + (safeUrl(r.source_url) ? `<a href="${esc(r.source_url)}" rel="noopener">${esc(r.source)}</a>` : esc(r.source)) + " · " : "";
  const notes = notesOf(r), link = formLink(r);
  $("sheet").innerHTML = `<h2>${esc(r.title)}</h2>
    <p class="src">${catLine}${src}${esc(metaOf(r))}</p>
    ${r.card_note ? `<p class="worn">${esc(r.card_note)}</p>` : ""}
    <div class="facts">${facts.map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join("")}</div>
    <h3>Ingredients</h3>${ingList(r.ingredients || [])}
    <h3>Steps</h3>${stepList(r.steps || [])}
    ${r.extra_title ? `<h3>${esc(r.extra_title)}</h3>${ingList(r.extra_ingredients || [])}${stepList(r.extra_steps || [])}` : ""}
    <h3>Cooking notes</h3>
    ${notes.length ? notes.map(n => `<div class="note"><p class="when">${n.cooked ? "Cooked " + esc(day(n.cooked)) + (clock(n.cooked) ? ", " + esc(clock(n.cooked)) : "") : "Note"}</p><p>${esc(n.text)}</p><p class="by">${n.name ? esc(n.name) + " · " : ""}${n.added ? "Added " + esc(day(n.added)) : ""}</p></div>`).join("")
      : `<p class="empty">No cooking notes yet.</p>`}
    ${canNote() ? noteFormHtml(r) : link ? `<a class="addnote" href="${esc(link)}" target="_blank" rel="noopener">Add a cooking note</a><p class="small">Opens a short Google Form.${[].concat(CFG.notesCsv || []).some(Boolean) ? " Your note shows up here within a few minutes." : ""}</p>` : ""}`;
  if (canNote()) wireNoteForm(r);
};

// ---------- Adding a cooking note on the recipe's own card (sent to the notes Google Form) ----------
const canNote = () => safeUrl(CFG.notesFormUrl) && CFG.notesFormFields && CFG.notesFormFields.recipe && CFG.notesFormFields.note;
const noteFormHtml = r => { const F = CFG.notesFormFields; return `<form class="noteform" id="noteform" method="post" target="rb_note_sink"
      action="${esc(CFG.notesFormUrl.replace(/\/(viewform|formResponse)?$/, "") + "/formResponse")}">
    <input type="hidden" name="${esc(F.recipe)}" value="${esc(r.title)}">
    <label for="n_note">Add a cooking note</label>
    <textarea id="n_note" name="${esc(F.note)}" rows="3" required placeholder="How did it turn out? Anything you'd change?"></textarea>
    ${F.name ? `<label for="n_name">Your name</label><input id="n_name" name="${esc(F.name)}" autocomplete="name">` : ""}
    <button class="addnote" type="submit" id="n_send">Add note</button>
    <p class="small" id="n_msg" role="status"></p>
  </form>`; };
let noteSending = null;
const wireNoteForm = r => {
  const form = $("noteform"); if (!form) return;
  try { const saved = localStorage.getItem("rb_name"); if (saved && $("n_name")) $("n_name").value = saved; } catch (e) {}
  form.addEventListener("submit", () => {
    noteSending = { recipe: r.title, text: $("n_note").value.trim(), name: $("n_name") ? $("n_name").value.trim() : "", id: r.id };
    try { if (noteSending.name) localStorage.setItem("rb_name", noteSending.name); } catch (e) {}
    $("n_send").disabled = true; $("n_msg").textContent = "Sending…";
  });
};
// When the form's answer loads in the hidden frame, the note has been sent. Show it right away.
const noteSink = $("rb_note_sink");
if (noteSink) noteSink.addEventListener("load", () => {
  if (!noteSending) return; const n = noteSending; noteSending = null;
  const now = new Date(); const iso = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
  NOTES.push({ recipe: n.recipe, cooked: "", added: iso, name: n.name, text: n.text });
  const r = RECIPES.find(x => x.id === n.id);
  if (r && current() === r) { detail(r); $("n_msg").textContent = "Added. Thanks!"; }
});

// ---------- Adding a recipe (sent to the recipe Google Form) ----------
const ADD_FIELDS = [
  ["name", "Name", { required: true }], ["category", "Category", { choices: true }], ["blurb", "Short description", { max: 60, hint: "60 letters at most" }],
  ["source", "Source", { hint: "Grandma's card, a cookbook, a website" }], ["source_url", "Source link", { hint: "https://…", type: "url" }],
  ["oven", "Oven", { hint: "350°F" }], ["time", "Time", { hint: "45 min" }], ["serves", "Serves"], ["makes", "Makes"],
  ["ingredients", "Ingredients", { required: true, long: true, hint: "One per line, like 2 cups | flour" }],
  ["steps", "Steps", { required: true, long: true, hint: "One step per line" }], ["card_note", "Card note", { long: true }],
  ["extra_title", "Batch title", { hint: "Double batch", extra: true }], ["extra_ingredients", "Batch ingredients", { long: true, extra: true }],
  ["extra_steps", "Batch steps", { long: true, extra: true }],
];
const canAdd = () => safeUrl(CFG.recipeFormUrl) && CFG.recipeFormFields && CFG.recipeFormFields.name;
let addBuilt = false, addSending = false;
const buildAdd = () => {
  if (addBuilt) return; addBuilt = true;
  const box = ([k, label, o = {}]) => { const name = CFG.recipeFormFields[k]; if (!name) return "";
    const at = `id="f_${k}" name="${esc(name)}" ${o.required ? "required" : ""} ${o.max ? `maxlength="${o.max}"` : ""} placeholder="${esc(o.hint || "")}"`;
    if (o.choices) return `<label for="f_${k}">${esc(label)}</label><select id="f_${k}" name="${esc(name)}"><option value="">Choose one</option>${CATS.map(c => `<option>${esc(c)}</option>`).join("")}</select>`;
    return `<label for="f_${k}">${esc(label)}${o.required ? " *" : ""}</label>` + (o.long ? `<textarea ${at} rows="5"></textarea>` : `<input ${at} type="${o.type || "text"}">`); };
  $("fields").innerHTML = ADD_FIELDS.filter(f => !(f[2] || {}).extra).map(box).join("");
  $("extrafields").innerHTML = ADD_FIELDS.filter(f => (f[2] || {}).extra).map(box).join("");
  const form = $("addform");
  form.action = CFG.recipeFormUrl.replace(/\/(viewform|formResponse)?$/, "") + "/formResponse";
  form.addEventListener("submit", () => { addSending = true; $("addsend").disabled = true; $("addmsg").textContent = "Sending…"; });
  // The form's answer lands in the hidden frame; when it loads, the recipe has been sent.
  $("rb_sink").addEventListener("load", () => {
    if (!addSending) return; addSending = false;
    const name = $("f_name").value.trim();
    form.reset(); $("addsend").disabled = false;
    $("addmsg").textContent = `Added${name ? " " + name : ""}. It shows in the recipe list within a few minutes.`;
  });
};
const addPage = () => {
  document.title = "Add a recipe · Family Recipe Box";
  buildAdd();
};

const current = () => RECIPES.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
const route = () => {
  const adding = location.hash === "#add" && canAdd(); const r = adding ? null : current();
  $("home").hidden = !!r || adding; $("detail").hidden = !r; $("add").hidden = !adding;
  adding ? addPage() : r ? detail(r) : home(); window.scrollTo(0, 0);
};
addEventListener("hashchange", route);
load().then(route).catch(() => { $("count").textContent = "The recipes didn't load. Try again in a moment."; });
})();
