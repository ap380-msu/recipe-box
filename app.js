(() => {
const CFG = window.RECIPE_BOX_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const BLURB_MAX = 60;
let MYREQUEST = null;
let RECIPES = [], NOTES = [], fromSheet = false;
// Supabase (the family database). Used when config.js has its address and publishable key.
let SB = null, USER = null, FAMILY = false, ADMIN = false;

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
  if (await sbInit()) { try { await sbReload(); fromSheet = true; return; } catch (e) { /* fall back to the sheet or the backup copy */ } }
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

// ---------- Supabase: loading, signing in ----------
const sbOn = () => !!(CFG.supabaseUrl && CFG.supabaseKey);
const loadScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const localIso = s => { if (!s) return ""; const t = new Date(s); if (isNaN(t)) return ""; return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}T${p2(t.getHours())}:${p2(t.getMinutes())}`; };
const photoUrl = path => path ? SB.storage.from("recipe-photos").getPublicUrl(path).data.publicUrl : "";
const recipeFromDb = d => ({
  id: d.id, title: d.name, blurb: d.blurb || "", category: d.category || "", source: d.source || "", source_url: d.source_url || "",
  added: localIso(d.created_at).slice(0, 10), oven: d.oven || "", time: d.time || "", serves: d.serves || "", makes: d.makes || "",
  card_note: d.card_note || "", ingredients: ingLines(d.ingredients), steps: lines(d.steps),
  extra_title: d.batch_title || "", extra_ingredients: ingLines(d.batch_ingredients), extra_steps: lines(d.batch_steps),
  photo: photoUrl(d.photo_path), card: photoUrl(d.card_photo_path),
  needsCheck: d.needs_check === true,
  stepPhotos: Object.fromEntries(Object.entries(d.step_photos || {}).filter(([, p]) => p).map(([i, p]) => [i, photoUrl(p)])), db: d,
});
const noteFromDb = d => ({ dbid: d.id, recipe: d.recipe_id, cooked: localIso(d.cooked_at), added: localIso(d.created_at).slice(0, 10), name: d.name || "", text: d.note });
const sbReload = async () => {
  const [r, n] = await Promise.all([SB.from("recipes").select("*"), SB.from("notes").select("*")]);
  if (r.error || n.error) throw (r.error || n.error);
  RECIPES = r.data.map(recipeFromDb); NOTES = n.data.map(noteFromDb);
};
const sbInit = async () => {
  if (!sbOn()) return false;
  try {
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
    SB = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } });
    const { data } = await SB.auth.getSession();
    await setUser(data && data.session);
    // The sign-in link comes back with ?code=… in the address; tidy it away once signed in.
    if (/[?&]code=/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
    SB.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      setTimeout(() => setUser(session).then(() => route()), 0);
    });
    return true;
  } catch (e) { SB = null; return false; }
};
const setUser = async session => {
  USER = (session && session.user) || null; FAMILY = false; ADMIN = false; MYREQUEST = null;
  if (USER) { try { localStorage.removeItem("rb_signin"); } catch (e) {} }
  if (USER) {
    try { const { data } = await SB.rpc("is_family"); FAMILY = data === true; } catch (e) { FAMILY = false; }
    // is_admin and join_requests come from supabase/5-join.sql; before it runs, both quietly come back empty.
    if (FAMILY) { try { const { data } = await SB.rpc("is_admin"); ADMIN = data === true; } catch (e) { ADMIN = false; } }
    else { try { const { data } = await SB.from("join_requests").select("name,created_at").limit(1); MYREQUEST = (data && data[0]) || null; } catch (e) { MYREQUEST = null; } }
  }
  renderAuth();
};
// The email address a sign-in code was just sent to, kept for an hour, when Supabase's codes run out.
const signinPending = () => {
  try { const p = JSON.parse(localStorage.getItem("rb_signin") || "null"); if (p && p.email && Date.now() - p.at < 3600e3) return p; } catch (e) {}
  return null;
};
const renderAuth = () => {
  const box = $("auth"); if (!box) return;
  if (!SB) { box.hidden = true; return; }
  box.hidden = false; box.classList.remove("open");
  if (USER) {
    box.innerHTML = `<span>Signed in as ${esc(USER.email || "")}${FAMILY ? "" : ", which isn't on the family list yet"}.</span>${ADMIN ? ` <a class="linkbtn" href="#family">Family list</a> ·` : ""} <button type="button" class="linkbtn" id="signout">Sign out</button>
      ${FAMILY ? "" : MYREQUEST ? `<div class="joinbox"><p>Thanks, ${esc(MYREQUEST.name)}. Your request to join is waiting for a family member to approve it. Once they do, reload this page.</p></div>`
        : `<div class="joinbox"><p>Ask to join and a family member can approve you. Then you can add recipes and notes.</p>
          <form id="joinform"><label for="joinname">Your name</label><input id="joinname" autocomplete="name" maxlength="80" required>
          <button class="btn" type="submit">Ask to join</button><span class="small" id="joinmsg" role="status"></span></form></div>`}`;
    box.classList.toggle("open", !FAMILY);
    $("signout").onclick = async () => { await SB.auth.signOut(); };
    if ($("joinform")) $("joinform").onsubmit = async e => {
      e.preventDefault(); const name = $("joinname").value.trim(); if (!name) return;
      $("joinmsg").textContent = "Sending…";
      const { error } = await SB.from("join_requests").insert({ email: String(USER.email || "").toLowerCase(), name });
      if (error && error.code !== "23505") { $("joinmsg").textContent = "That didn't send: " + error.message; return; }
      MYREQUEST = { name }; renderAuth();
    };
    return;
  }
  // Sign in by email. The email has both a link (for a normal browser) and a code. The code is for the
  // home screen app on a phone, which keeps its own sign-in apart from Safari, so the link can't reach it.
  const pending = signinPending();
  box.innerHTML = `<button type="button" class="linkbtn" id="signin">Family sign in</button>
    <form id="signinform" hidden><label for="signinemail">Your email</label><input id="signinemail" type="email" autocomplete="email" required>
    <button class="btn" type="submit">Email me a sign-in code</button><span class="small" id="signinmsg" role="status"></span></form>
    <form id="codeform" hidden><label for="signincode">Code from the email</label><input id="signincode" inputmode="numeric" autocomplete="one-time-code" maxlength="14" required>
    <button class="btn" type="submit">Sign in</button><span class="small" id="codemsg" role="status"></span>
    <button type="button" class="linkbtn" id="codeagain">Use a different email or send a new code</button></form>`;
  const showCode = email => {
    $("signinform").hidden = true; $("codeform").hidden = false; box.classList.add("open");
    $("codemsg").textContent = `We emailed a code to ${email}. Type it here, or open the email's link in this browser.`;
  };
  $("signin").onclick = () => {
    const open = $("signinform").hidden && $("codeform").hidden;
    if (!open) { $("signinform").hidden = true; $("codeform").hidden = true; box.classList.remove("open"); return; }
    const p = signinPending(); if (p) { showCode(p.email); $("signincode").focus(); return; }
    $("signinform").hidden = false; box.classList.add("open"); $("signinemail").focus();
  };
  $("signinform").onsubmit = async e => {
    e.preventDefault(); const msg = $("signinmsg"); const email = $("signinemail").value.trim(); msg.textContent = "Sending…";
    const { error } = await SB.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    if (error) { msg.textContent = "That email couldn't be sent: " + error.message; return; }
    try { localStorage.setItem("rb_signin", JSON.stringify({ email, at: Date.now() })); } catch (e2) {}
    showCode(email); $("signincode").focus();
  };
  $("codeform").onsubmit = async e => {
    e.preventDefault(); const p = signinPending(); const msg = $("codemsg");
    const token = $("signincode").value.replace(/\D/g, "");
    if (!p) { msg.textContent = "That code has run out. Send a new one."; return; }
    if (token.length < 6) { msg.textContent = "The code is the 6 or more numbers in the email."; return; }
    msg.textContent = "Checking…";
    const { error } = await SB.auth.verifyOtp({ email: p.email, token, type: "email" });
    if (error) { msg.textContent = "That code didn't work. Check it against the newest email, or send a new one."; return; }
    try { localStorage.removeItem("rb_signin"); } catch (e2) {}
  };
  $("codeagain").onclick = () => {
    try { localStorage.removeItem("rb_signin"); } catch (e2) {}
    $("codeform").hidden = true; $("signinform").hidden = false; $("signinemail").focus();
  };
  // Leaving for the Mail app can reload the home screen app, so reopen the code box where it was.
  if (pending) showCode(pending.email);
};

// Shrinks a photo to at most 1600 pixels on its long side before upload, so the free storage lasts.
// Recipe card scans keep 2400 pixels so the handwriting stays readable.
const shrinkPhoto = (file, max = 1600) => new Promise((ok, no) => {
  const img = new Image(); const url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : no(new Error("photo")), "image/jpeg", 0.85); };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error("That photo couldn't be read.")); };
  img.src = url;
});
const uploadPhoto = async (id, file, kind = "dish") => {
  const blob = await shrinkPhoto(file, kind === "card" ? 2400 : 1600); const path = `${id}/${kind}-${Date.now()}.jpg`;
  const { error } = await SB.storage.from("recipe-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error; return path;
};
const uniqueId = name => { const base = slug(name) || "recipe"; let id = base, n = 2; while (RECIPES.some(r => r.id === id)) id = `${base}-${n++}`; return id; };
const ROW_KEYS = ["name", "blurb", "category", "source", "source_url", "oven", "time", "serves", "makes", "ingredients", "steps", "card_note", "batch_title", "batch_ingredients", "batch_steps"];
const FORM_TO_ROW = { extra_title: "batch_title", extra_ingredients: "batch_ingredients", extra_steps: "batch_steps" };
const cleanRow = src => { const row = {}; for (const k of ROW_KEYS) { const v = String(src[k] ?? "").trim(); row[k] = v || null; }
  row.ingredients = row.ingredients || ""; row.steps = row.steps || ""; if (row.category && !CATS.includes(row.category)) row.category = null;
  if (row.blurb) row.blurb = row.blurb.slice(0, BLURB_MAX); return row; };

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
// The step you tapped keeps an outline, to hold your place while the page is open.
const HERE = new Map();
const stepList = (list, r, key = "a") => `<ol class="steps">${list.map((s, i) => { const ph = r && r.stepPhotos && r.stepPhotos[i], k = key + i, on = r && HERE.get(r.id) === k;
  return `<li data-step-k="${k}" tabindex="0"${on ? ' class="here" aria-current="step"' : ""}><div><span>${esc(s)}</span>${ph ? `<a class="stepphoto zoom" href="${esc(ph)}" target="_blank" rel="noopener"><img src="${esc(ph)}" alt="Step ${i + 1}" loading="lazy"></a>` : ""}${r && r.editPhotos ? stepTools(r, i) : ""}</div></li>`; }).join("")}</ol>`;
const stepTools = (r, i) => `<span class="phototools"><label class="minibtn">${r.stepPhotos[i] ? "Replace photo" : "Add a photo"}<input type="file" accept="image/*" data-step="${i}" hidden></label>${r.stepPhotos[i] ? `<button type="button" class="minibtn" data-unstep="${i}">Remove</button>` : ""}</span>`;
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

// Each category has a color and a line icon. Anything else uses the "Other" look.
const LOOK = {
  "Breakfast": ["#FDBA74", "M12 3c4 0 7 6 7 10a7 7 0 0 1-14 0c0-4 3-10 7-10z"],
  "Breads": ["#FCD34D", "M4 12a8 5 0 0 1 16 0v7H4z M8 11v3 M12 10v3 M16 11v3"],
  "Mains": ["#86EFAC", "M3 10h18 M5 10v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7 M9 6.5c0-1 1-1 1-2.5 M14 6.5c0-1 1-1 1-2.5"],
  "Sides": ["#5EEAD4", "M5 19c0-8 6-14 14-14 0 8-6 14-14 14z M5 19l7-7"],
  "Snacks & Appetizers": ["#A5B4FC", "M3 11h18a9 8 0 0 1-18 0z M8 8l1-3 M12 8V4 M16 8l-1-3"],
  "Desserts": ["#F9A8D4", "M12 3a9 9 0 1 0 9 9a3 3 0 0 1-3-3a3 3 0 0 1-3-3a3 3 0 0 1-3-3z M8.5 12h.01 M12 16h.01 M15.5 14h.01"],
  "Drinks": ["#93C5FD", "M6 4h12l-1.5 15a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z M6.5 9h11"],
};
const OTHER_LOOK = ["#D6D3D1", "M4 6h16v12H4z M8 10h8 M8 14h5"];
const lookOf = r => LOOK[catOf(r)] || OTHER_LOOK;
const icon = (r, cls) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${lookOf(r)[1]}"/></svg>`;
const shortMeta = r => [r.time, r.serves ? "Serves " + r.serves : r.makes ? "Makes " + r.makes : ""].filter(Boolean).join(" · ");
const addedAt = r => (r.db && r.db.created_at) || r.added || "";
const cssUrl = u => `url('${String(u).replace(/['\\\n\r]/g, encodeURIComponent)}')`;
const featureHtml = r => { const c = lookOf(r)[0], ph = r.photo;
  return `<a class="feature${ph ? " hasphoto" : ""}" href="#${esc(r.id)}" style="background-color:${c}${ph ? `;background-image:${esc(cssUrl(ph))}` : ""}">
    <div class="top"><span class="tag">Newest${catOf(r) !== OTHER ? " · " + esc(catOf(r)) : ""}</span>${ph ? "" : icon(r, "big")}</div>
    <div><h2>${esc(r.title)}</h2>${shortMeta(r) ? `<p>${esc(shortMeta(r))}</p>` : blurbOf(r) ? `<p>${esc(blurbOf(r))}</p>` : ""}</div></a>`; };
const tileHtml = r => `<a class="tile" href="#${esc(r.id)}"><span class="badge" style="background-color:${lookOf(r)[0]}${r.photo ? `;background-image:${esc(cssUrl(r.photo))}` : ""}">${r.photo ? "" : icon(r, "")}</span>
  <span><h2>${esc(r.title)}</h2><p>${esc(r.time || r.makes || catOf(r))}</p></span></a>`;
const home = () => {
  document.title = "Family Recipe Box";
  $("count").textContent = RECIPES.length === 1 ? "1 recipe" : RECIPES.length + " recipes";
  const used = [...new Set(RECIPES.map(catOf))].sort((x, y) => catOrder(x) - catOrder(y));
  if (CAT && !used.includes(CAT)) CAT = "";
  $("cats").innerHTML = used.length > 1 ? ["", ...used].map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === CAT}">${esc(c || "All")}</button>`).join("") : "";
  // Redrawing the tabs keeps the tapped tab focused and in view.
  $("cats").querySelectorAll(".chip").forEach((b, i) => b.addEventListener("click", () => { CAT = b.dataset.cat; home(); const n = $("cats").querySelectorAll(".chip")[i]; if (n) { n.focus({ preventScroll: true }); n.scrollIntoView && n.scrollIntoView({ block: "nearest", inline: "nearest" }); } }));
  // The newest recipe in the chosen category gets the big card; the rest follow by name.
  const shown = RECIPES.filter(r => !CAT || catOf(r) === CAT);
  const newest = [...shown].sort((x, y) => String(addedAt(y)).localeCompare(String(addedAt(x))))[0];
  const rest = shown.filter(r => r !== newest).sort((x, y) => x.title.localeCompare(y.title));
  $("list").innerHTML = shown.length ? featureHtml(newest) + rest.map(tileHtml).join("") : `<p class="empty">No recipes yet.</p>`;
  $("tip").textContent = "";
  $("addbtn").hidden = !canAdd();
  $("pendingtip").hidden = true;
  if (SB && FAMILY) Promise.all([
    SB.from("submissions").select("id", { count: "exact", head: true }),
    ADMIN ? SB.from("join_requests").select("id", { count: "exact", head: true }) : Promise.resolve({ count: 0 }),
  ]).then(([s, j]) => {
    const bits = [];
    if (s.count) bits.push(`<a href="#add">${s.count === 1 ? "1 suggested recipe is" : s.count + " suggested recipes are"} waiting for your OK</a>`);
    if (j.count) bits.push(`<a href="#family">${j.count === 1 ? "1 person asked" : j.count + " people asked"} to join</a>`);
    if (bits.length) { $("pendingtip").hidden = false; $("pendingtip").innerHTML = bits.join(" · "); }
  });
};

// Ingredients ticked off stay ticked while the page is open.
const GOT = new Map();
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`;
const ingChecks = (r, key, list) => `<ul class="ing">${list.map(([a, b], i) => { const k = key + i, on = (GOT.get(r.id) || new Set()).has(k);
  return `<li><button type="button" data-k="${k}" aria-pressed="${on}"><span class="box">${CHECK}</span><span class="amt">${esc(a)}</span><span class="item">${esc(b)}</span></button></li>`; }).join("")}</ul>`;
const gotLabel = r => { const n = (GOT.get(r.id) || new Set()).size; return n ? `${n} of ${(r.ingredients || []).length + (r.extra_ingredients || []).length} ready` : "Tap to check off"; };
const detail = r => {
  document.title = r.title + " · Family Recipe Box";
  const [color] = lookOf(r);
  const facts = [["Oven", r.oven], ["Time", r.time], ["Serves", r.serves], ["Makes", r.makes]].filter(x => x[1]);
  const src = r.source ? "From " + (safeUrl(r.source_url) ? `<a href="${esc(r.source_url)}" rel="noopener">${esc(r.source)}</a>` : esc(r.source)) : "";
  const notes = notesOf(r), link = formLink(r);
  const metaLine = [src, esc(metaOf(r))].filter(Boolean).join(" · ");
  $("sheet").style.setProperty("--cat", color);
  $("sheet").innerHTML = `<header class="head" style="background:${color}">
      <div class="bar"><a class="round" href="#" aria-label="Back to all recipes"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a><img class="tin" src="img/tin.jpg" alt=""></div>
      ${r.photo ? `<img class="photo" src="${esc(r.photo)}" alt="${esc(r.title)}">` : icon(r, "big")}
      <div>${catOf(r) !== OTHER ? `<span class="kicker">${esc(catOf(r))}</span>` : ""}<h1>${esc(r.title)}</h1>${blurbOf(r) ? `<p class="blurb">${esc(blurbOf(r))}</p>` : ""}</div>
      ${facts.length ? `<div class="facts">${facts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` : ""}
    </header>
    <div class="body">
      ${r.card ? `<section class="cardscan"><a class="zoom" href="${esc(r.card)}" target="_blank" rel="noopener" aria-label="See the original recipe card full size"><img src="${esc(r.card)}" alt="The original recipe card for ${esc(r.title)}"><span>Original card · tap to enlarge</span></a></section>` : ""}
      ${r.needsCheck ? `<div class="checkme" id="checkme"><span>${r.card ? "Read from the card by the recipe reader. Check it against the card." : "Added by the recipe reader. Give it a quick check."}</span>${SB && FAMILY ? `<button type="button" class="minibtn" id="checked">Looks right</button>` : ""}</div>` : ""}
      ${r.card_note ? `<p class="worn">${esc(r.card_note)}</p>` : ""}
      <section><div class="secthead"><h2>Ingredients</h2><span id="gotlabel">${gotLabel(r)}</span></div>${ingChecks(r, "a", r.ingredients || [])}</section>
      <section><div class="secthead stephead"><h2>Steps</h2><span>Tap a step to hold your place</span></div>${stepList(r.steps || [], r)}</section>
      ${r.extra_title ? `<section class="batch"><h2>${esc(r.extra_title)}</h2>${ingChecks(r, "b", r.extra_ingredients || [])}${stepList(r.extra_steps || [], { id: r.id }, "b")}</section>` : ""}
      <section class="notes"><h2>Family notes</h2>
      ${notes.length ? notes.map(n => `<div class="note"><p class="when">${n.cooked ? "Cooked " + esc(day(n.cooked)) + (clock(n.cooked) ? ", " + esc(clock(n.cooked)) : "") : n.added ? esc(day(n.added)) : "Note"}</p><p>${esc(n.text)}</p>${n.name || (SB && FAMILY && n.dbid) ? `<p class="by">${n.name ? esc(n.name) : ""}${n.name && SB && FAMILY && n.dbid ? " · " : ""}${SB && FAMILY && n.dbid ? `<button type="button" class="linkbtn delnote" data-id="${esc(n.dbid)}">Delete</button>` : ""}</p>` : ""}</div>`).join("")
        : `<p class="empty">No notes yet.</p>`}
      ${SB ? sbNoteHtml(r) : canNote() ? noteFormHtml(r) : link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Add a cooking note</a><p class="small">Opens a short Google Form.</p>` : ""}
      </section>
      ${metaLine ? `<p class="src">${metaLine}</p>` : ""}
    </div>`;
  // Card scans and step photos open full size; with no dialog support the link opens the photo itself.
  const viewer = $("viewer");
  $("sheet").querySelectorAll("a.zoom").forEach(a => a.onclick = e => {
    if (!viewer || typeof viewer.showModal !== "function") return;
    e.preventDefault(); viewer.querySelector("img").src = a.href; viewer.querySelector("img").alt = a.querySelector("img").alt; viewer.showModal();
  });
  $("sheet").querySelectorAll(".ing button").forEach(b => b.onclick = () => {
    const set = GOT.get(r.id) || new Set(); GOT.set(r.id, set);
    const k = b.dataset.k; set.has(k) ? set.delete(k) : set.add(k);
    b.setAttribute("aria-pressed", set.has(k)); $("gotlabel").textContent = gotLabel(r);
  });
  const steps = [...$("sheet").querySelectorAll(".steps li[data-step-k]")];
  const hold = li => {
    const k = li.dataset.stepK, keep = HERE.get(r.id) !== k;
    keep ? HERE.set(r.id, k) : HERE.delete(r.id);
    steps.forEach(x => { const on = keep && x === li; x.classList.toggle("here", on); on ? x.setAttribute("aria-current", "step") : x.removeAttribute("aria-current"); });
  };
  steps.forEach(li => {
    li.addEventListener("click", e => { if (e.target.closest("a, button, label, input")) return; hold(li); });
    li.addEventListener("keydown", e => { if (e.target !== li || (e.key !== "Enter" && e.key !== " ")) return; e.preventDefault(); hold(li); });
  });
  if (SB) wireSbDetail(r); else if (canNote()) wireNoteForm(r);
};

// ---------- Supabase: notes, editing and deleting on the recipe card ----------
const sbNoteHtml = r => {
  if (!FAMILY) return `<p class="small">${USER ? "Only family members can add notes." : "Family members can sign in on the main page to add a note, edit or delete."}</p>`;
  return `<form class="noteform" id="sbnoteform">
    <label for="n_note">Add a note</label>
    <textarea id="n_note" rows="3" required placeholder="How did it turn out? Anything to change next time?"></textarea>
    <label for="n_cooked">When you cooked it (optional)</label><input id="n_cooked" type="date">
    <label for="n_name">Your name</label><input id="n_name" autocomplete="name">
    <button class="btn" type="submit" id="n_send">Save note</button>
    <p class="small" id="n_msg" role="status"></p>
  </form>
  </section>${photoPanel(r)}<section class="tools"><a class="btn ghost" href="#edit/${esc(r.id)}">Edit recipe</a> <button type="button" class="btn danger" id="delrecipe">Delete recipe</button>`;
};
// Photos: the finished dish, a scan of the original card, and one per step. Family only.
// The card and step photos need the photos update in supabase/3-photos.sql; until it's run, only the dish photo shows.
const photosReady = () => RECIPES.some(x => x.db && "step_photos" in x.db);
const photoPanel = r => `<section class="photos"><h2>Photos</h2><p class="small">From your phone, take a photo or pick one you already have.</p>
  <div class="photorow"><span>Finished dish</span><span class="phototools"><label class="minibtn">${r.photo ? "Replace" : "Add"}<input type="file" accept="image/*" data-kind="dish" hidden></label>${r.photo ? `<button type="button" class="minibtn" data-unkind="dish">Remove</button>` : ""}</span></div>
  ${photosReady() ? `<div class="photorow"><span>Recipe card</span><span class="phototools"><label class="minibtn">${r.card ? "Replace" : "Add"}<input type="file" accept="image/*" data-kind="card" hidden></label>${r.card ? `<button type="button" class="minibtn" data-unkind="card">Remove</button>` : ""}</span></div>
  <div class="photorow"><span>Step photos</span><button type="button" class="minibtn" id="stepedit" aria-pressed="${!!r.editPhotos}">${r.editPhotos ? "Done" : "Add or change"}</button></div>` : ""}
  <p class="small" id="photomsg" role="status"></p></section>`;
const COLS_FOR = { dish: "photo_path", card: "card_photo_path" };
const savePhotoChange = async (r, change, oldPath, label) => {
  $("photomsg").textContent = "Saving…";
  const { error } = await SB.from("recipes").update(change).eq("id", r.id);
  if (error) { $("photomsg").textContent = "That photo didn't save: " + error.message; return false; }
  if (oldPath) await SB.storage.from("recipe-photos").remove([oldPath]);
  const keep = !!r.editPhotos; await sbReload(); const fresh = RECIPES.find(x => x.id === r.id);
  if (fresh) { fresh.editPhotos = keep; detail(fresh); $("photomsg").textContent = label; } return true;
};
const wirePhotos = r => {
  const box = $("sheet");
  box.querySelectorAll("input[type=file][data-kind]").forEach(inp => inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return; const kind = inp.dataset.kind;
    $("photomsg").textContent = "Uploading…";
    try { const path = await uploadPhoto(r.id, file, kind); await savePhotoChange(r, { [COLS_FOR[kind]]: path }, (r.db || {})[COLS_FOR[kind]], kind === "card" ? "Recipe card added." : "Dish photo added."); }
    catch (e) { $("photomsg").textContent = "That photo didn't upload: " + (e.message || e); }
  });
  box.querySelectorAll("[data-unkind]").forEach(b => b.onclick = async () => {
    const kind = b.dataset.unkind; if (!confirm(kind === "card" ? "Remove the recipe card photo?" : "Remove the dish photo?")) return;
    await savePhotoChange(r, { [COLS_FOR[kind]]: null }, (r.db || {})[COLS_FOR[kind]], "Removed.");
  });
  if ($("stepedit")) $("stepedit").onclick = () => { r.editPhotos = !r.editPhotos; detail(r); const s = box.querySelector(".steps"); if (r.editPhotos && s && s.scrollIntoView) s.scrollIntoView({ block: "start" }); };
  box.querySelectorAll("input[type=file][data-step]").forEach(inp => inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return; const i = inp.dataset.step; const old = ((r.db || {}).step_photos || {})[i];
    $("photomsg").textContent = "Uploading…";
    try { const path = await uploadPhoto(r.id, file, "step" + (+i + 1)); await savePhotoChange(r, { step_photos: { ...((r.db || {}).step_photos || {}), [i]: path } }, old, `Photo added to step ${+i + 1}.`); }
    catch (e) { $("photomsg").textContent = "That photo didn't upload: " + (e.message || e); }
  });
  box.querySelectorAll("[data-unstep]").forEach(b => b.onclick = async () => {
    const i = b.dataset.unstep; if (!confirm(`Remove the photo from step ${+i + 1}?`)) return;
    const sp = { ...((r.db || {}).step_photos || {}) }; const old = sp[i]; delete sp[i];
    await savePhotoChange(r, { step_photos: sp }, old, "Removed.");
  });
};
const wireSbDetail = r => {
  document.querySelectorAll(".delnote").forEach(b => b.onclick = async () => {
    if (!confirm("Delete this note? This can't be undone.")) return;
    const { error } = await SB.from("notes").delete().eq("id", b.dataset.id);
    if (error) { alert("That note couldn't be deleted: " + error.message); return; }
    await sbReload(); detail(r);
  });
  if (!FAMILY) return;
  wirePhotos(r);
  if ($("checked")) $("checked").onclick = async () => {
    const { error } = await SB.from("recipes").update({ needs_check: false }).eq("id", r.id);
    if (error) { alert("That didn't save: " + error.message); return; }
    await sbReload(); const fresh = RECIPES.find(x => x.id === r.id); if (fresh) detail(fresh);
  };
  try { const saved = localStorage.getItem("rb_name"); if (saved) $("n_name").value = saved; } catch (e) {}
  $("sbnoteform").onsubmit = async e => {
    e.preventDefault(); $("n_send").disabled = true; $("n_msg").textContent = "Saving…";
    const name = $("n_name").value.trim(); try { if (name) localStorage.setItem("rb_name", name); } catch (e2) {}
    const d = $("n_cooked").value;
    const { error } = await SB.from("notes").insert({ recipe_id: r.id, note: $("n_note").value.trim(), cooked_at: d ? new Date(d + "T12:00:00").toISOString() : null, name: name || null, added_by: USER.email });
    if (error) { $("n_send").disabled = false; $("n_msg").textContent = "That note didn't save: " + error.message; return; }
    await sbReload(); detail(r); $("n_msg").textContent = "Added. Thanks!";
  };
  $("delrecipe").onclick = async () => {
    if (!confirm(`Delete ${r.title} and its notes? This can't be undone.`)) return;
    const { error } = await SB.from("recipes").delete().eq("id", r.id);
    if (error) { alert("That recipe couldn't be deleted: " + error.message); return; }
    const d = r.db || {}; const paths = [d.photo_path, d.card_photo_path, ...Object.values(d.step_photos || {})].filter(Boolean);
    if (paths.length) await SB.storage.from("recipe-photos").remove(paths);
    await sbReload(); location.hash = "";
  };
};

// ---------- Adding a cooking note on the recipe's own card (sent to the notes Google Form) ----------
const canNote = () => safeUrl(CFG.notesFormUrl) && CFG.notesFormFields && CFG.notesFormFields.recipe && CFG.notesFormFields.note;
const noteFormHtml = r => { const F = CFG.notesFormFields; return `<form class="noteform" id="noteform" method="post" target="rb_note_sink"
      action="${esc(CFG.notesFormUrl.replace(/\/(viewform|formResponse)?$/, "") + "/formResponse")}">
    <input type="hidden" name="${esc(F.recipe)}" value="${esc(r.title)}">
    <label for="n_note">Add a note</label>
    <textarea id="n_note" name="${esc(F.note)}" rows="3" required placeholder="How did it turn out? Anything to change next time?"></textarea>
    ${F.name ? `<label for="n_name">Your name</label><input id="n_name" name="${esc(F.name)}" autocomplete="name">` : ""}
    <button class="btn" type="submit" id="n_send">Save note</button>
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
const canAdd = () => !!SB || (safeUrl(CFG.recipeFormUrl) && CFG.recipeFormFields && CFG.recipeFormFields.name);
let EDITING = null;
let addBuilt = false, addSending = false;
const buildAdd = () => {
  if (addBuilt) return; addBuilt = true;
  const box = ([k, label, o = {}]) => { const name = SB ? k : (CFG.recipeFormFields || {})[k]; if (!name) return "";
    const at = `id="f_${k}" name="${esc(name)}" ${o.required ? "required" : ""} ${o.max ? `maxlength="${o.max}"` : ""} placeholder="${esc(o.hint || "")}"`;
    if (o.choices) return `<label for="f_${k}">${esc(label)}</label><select id="f_${k}" name="${esc(name)}"><option value="">Choose one</option>${CATS.map(c => `<option>${esc(c)}</option>`).join("")}</select>`;
    return `<label for="f_${k}">${esc(label)}${o.required ? " *" : ""}</label>` + (o.long ? `<textarea ${at} rows="5"></textarea>` : `<input ${at} type="${o.type || "text"}">`); };
  $("fields").innerHTML = ADD_FIELDS.filter(f => !(f[2] || {}).extra).map(box).join("");
  $("extrafields").innerHTML = ADD_FIELDS.filter(f => (f[2] || {}).extra).map(box).join("");
  const form = $("addform");
  if (SB) { buildSbAdd(form); return; }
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
const addPage = (editId) => {
  buildAdd();
  if (!SB) { document.title = "Add a recipe · Family Recipe Box"; return; }
  EDITING = editId ? RECIPES.find(x => x.id === editId) || null : null;
  const f = $("addform"); f.reset(); $("addmsg").textContent = "";
  $("addtitle").textContent = EDITING ? "Edit " + EDITING.title : "Add a recipe";
  document.title = (EDITING ? "Edit recipe" : "Add a recipe") + " · Family Recipe Box";
  $("addsend").textContent = EDITING ? "Save changes" : FAMILY ? "Add recipe" : "Send for the family to approve";
  $("addnote").textContent = FAMILY ? "Boxes with * are needed. Everything else is optional."
    : "You're not signed in, so a family member will look this over before it shows up. Boxes with * are needed.";
  $("photorow").hidden = !FAMILY; $("submitterrow").hidden = FAMILY; $("cardrow").hidden = !photosReady();
  if (EDITING) { const d = EDITING.db || {}; for (const [k] of ADD_FIELDS) { const el = $("f_" + k); if (el) el.value = d[FORM_TO_ROW[k] || (k === "source_url" ? "source_url" : k)] ?? ""; }
    if ($("f_name")) $("f_name").value = d.name || ""; }
  renderPending();
  $("quickadd").hidden = !(FAMILY && !EDITING && importReady()); $("qa_msg").textContent = "";
};
const buildSbAdd = form => {
  form.removeAttribute("action"); form.removeAttribute("target");
  $("fields").insertAdjacentHTML("beforeend", `<div id="photorow" hidden><label for="f_photo">Finished dish photo (optional)</label><input id="f_photo" type="file" accept="image/*"><div id="cardrow"><label for="f_cardphoto">Recipe card photo (optional)</label><input id="f_cardphoto" type="file" accept="image/*"></div></div>
    <div id="submitterrow" hidden><label for="f_submitter">Your name</label><input id="f_submitter" autocomplete="name"></div>`);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const src = {}; for (const [k] of ADD_FIELDS) { const el = $("f_" + k); if (el) src[FORM_TO_ROW[k] || k] = el.value; }
    const row = cleanRow(src); if (!row.name) return;
    $("addsend").disabled = true; $("addmsg").textContent = "Saving…";
    try {
      if (FAMILY) {
        const id = EDITING ? EDITING.id : uniqueId(row.name);
        const file = $("f_photo").files[0]; if (file) row.photo_path = await uploadPhoto(id, file);
        const card = $("f_cardphoto").files[0]; if (card && photosReady()) row.card_photo_path = await uploadPhoto(id, card, "card");
        if (EDITING && EDITING.db && "needs_check" in EDITING.db) row.needs_check = false;
        const res = EDITING ? await SB.from("recipes").update(row).eq("id", id) : await SB.from("recipes").insert({ ...row, id, added_by: USER.email });
        if (res.error) throw res.error;
        await sbReload(); location.hash = "#" + id;
      } else {
        const { error } = await SB.from("submissions").insert({ recipe: row, submitted_by: $("f_submitter").value.trim() || null });
        if (error) throw error;
        form.reset(); $("addmsg").textContent = `Thanks! A family member will look over ${row.name} and add it.`;
      }
    } catch (err) { $("addmsg").textContent = "That didn't save: " + (err.message || err); }
    $("addsend").disabled = false;
  });
};
// ---------- Quick add: the recipe reader turns a card photo, a link or a saved PDF into a recipe ----------
// Runs in Supabase (supabase/functions/import-recipe). Family only; shows once supabase/4-import.sql has run.
const importReady = () => RECIPES.some(x => x.db && "needs_check" in x.db);
const callReader = async body => {
  const { data, error } = await SB.functions.invoke("import-recipe", { body });
  if (!error) return data;
  let msg = "";
  try { msg = (await error.context.json()).error; } catch (e) { /* no readable answer */ }
  if (!msg && error.context && error.context.status === 404) msg = "Photo and link import isn't switched on yet.";
  throw new Error(msg || "The recipe reader couldn't be reached. Try again in a minute.");
};
const quickBusy = (on, text) => { $("qa_msg").textContent = text || ""; document.querySelectorAll(".quickbtn").forEach(b => b.setAttribute("aria-busy", on)); };
const wireQuickAdd = () => {
  $("qa_linkbtn").onclick = () => { const f = $("qa_linkform"); f.hidden = !f.hidden; $("qa_linkbtn").setAttribute("aria-expanded", !f.hidden); if (!f.hidden) $("qa_url").focus(); };
  $("qa_photo").onchange = async () => {
    const file = $("qa_photo").files[0]; if (!file) return; $("qa_photo").value = "";
    quickBusy(true, "Uploading the photo…");
    let path = "";
    try {
      const blob = await shrinkPhoto(file, 2400); path = `imports/${Date.now()}.jpg`;
      const up = await SB.storage.from("recipe-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      quickBusy(true, "Reading the card. This takes about 30 seconds…");
      const res = await callReader({ kind: "photo", path });
      await sbReload(); location.hash = "#" + res.id;
    } catch (e) {
      if (path) await SB.storage.from("recipe-photos").remove([path]);
      quickBusy(false, (e.message || String(e)));
    }
    quickBusy(false, $("qa_msg").textContent);
  };
  // A recipe page saved as a PDF (Safari: Share, then Print or Save to Files), for sites that won't let the reader in.
  $("qa_pdf").onchange = async () => {
    const file = $("qa_pdf").files[0]; if (!file) return; $("qa_pdf").value = "";
    if (file.size > 8 * 1024 * 1024) { quickBusy(false, "That PDF is too big. Try one under 8 MB."); return; }
    quickBusy(true, "Reading the PDF. This takes about 30 seconds…");
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("That file couldn't be opened.")); r.readAsDataURL(file); });
      const res = await callReader({ kind: "pdf", data });
      await sbReload(); location.hash = "#" + res.id;
    } catch (e) { quickBusy(false, e.message || String(e)); return; }
    quickBusy(false);
  };
  $("qa_linkform").onsubmit = async e => {
    e.preventDefault(); const url = $("qa_url").value.trim(); if (!url) return;
    quickBusy(true, "Reading the page…");
    try { const res = await callReader({ kind: "link", url }); $("qa_url").value = ""; await sbReload(); location.hash = "#" + res.id; }
    catch (err) { quickBusy(false, err.message || String(err)); return; }
    quickBusy(false);
  };
};
wireQuickAdd();

// Recipes waiting for approval, shown to family on the Add a recipe page.
const renderPending = async () => {
  const box = $("pending"); if (!box) return;
  if (!SB || !FAMILY || EDITING) { box.hidden = true; return; }
  const { data, error } = await SB.from("submissions").select("*").order("created_at");
  if (error || !data.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<h3>Waiting for your OK</h3>` + data.map(s => `<div class="note"><p class="when">${esc((s.recipe || {}).name || "Untitled")}</p>
    <p class="by">${s.submitted_by ? "From " + esc(s.submitted_by) + " · " : ""}Sent ${esc(day(localIso(s.created_at)))}</p>
    <p class="small">${esc(((s.recipe || {}).ingredients || "").split("\n").slice(0, 3).join(", "))}…</p>
    <button type="button" class="btn" data-ok="${esc(s.id)}">Approve</button> <button type="button" class="linkbtn" data-no="${esc(s.id)}">Discard</button></div>`).join("");
  box.querySelectorAll("[data-ok]").forEach(b => b.onclick = async () => {
    const s = data.find(x => String(x.id) === b.dataset.ok); const row = cleanRow(s.recipe || {}); if (!row.name) return;
    const id = uniqueId(row.name);
    const { error: e1 } = await SB.from("recipes").insert({ ...row, id, added_by: s.submitted_by ? "Suggested by " + s.submitted_by : "Suggested" });
    if (e1) { alert("That recipe couldn't be added: " + e1.message); return; }
    await SB.from("submissions").delete().eq("id", s.id); await sbReload(); renderPending();
  });
  box.querySelectorAll("[data-no]").forEach(b => b.onclick = async () => {
    if (!confirm("Discard this suggestion?")) return;
    await SB.from("submissions").delete().eq("id", b.dataset.no); renderPending();
  });
};

// ---------- Family list: approvers say yes or no to people who asked to join ----------
const familyPage = async () => {
  document.title = "Family list · Family Recipe Box"; $("familymsg").textContent = "";
  const [req, mem] = await Promise.all([SB.from("join_requests").select("*").order("created_at"), SB.from("family").select("*").order("added_at")]);
  const me = String(USER.email || "").toLowerCase();
  $("joinlist").innerHTML = `<h2>Asking to join</h2>` + ((req.data || []).length ? req.data.map(q => `<div class="person"><span><b>${esc(q.name)}</b><span class="small">${esc(q.email)} · asked ${esc(day(localIso(q.created_at)))}</span></span>
      <span class="phototools"><button type="button" class="minibtn" data-yes="${esc(q.id)}">Approve</button><button type="button" class="minibtn" data-no="${esc(q.id)}">Decline</button></span></div>`).join("")
    : `<p class="empty">Nobody is waiting right now.</p>`);
  $("memberlist").innerHTML = `<h2>On the list</h2>` + (mem.data || []).map(m => `<div class="person"><span><b>${esc(m.name || m.email)}</b><span class="small">${m.name ? esc(m.email) + " · " : ""}${m.is_admin ? "Approver" : "Family"}</span></span>
      ${String(m.email).toLowerCase() === me ? `<span class="small">You</span>` : `<span class="phototools"><button type="button" class="minibtn" data-approver="${esc(m.email)}" data-make="${!m.is_admin}">${m.is_admin ? "Remove approver" : "Make approver"}</button><button type="button" class="minibtn" data-remove="${esc(m.email)}">Remove</button></span>`}</div>`).join("");
  const act = async (fn, args, done) => { $("familymsg").textContent = "Saving…"; const { error } = await SB.rpc(fn, args);
    $("familymsg").textContent = error ? "That didn't save: " + error.message : done; if (!error) { const keep = $("familymsg").textContent; await familyPage(); $("familymsg").textContent = keep; } };
  document.querySelectorAll("[data-yes]").forEach(b => b.onclick = () => act("approve_join", { request_id: +b.dataset.yes }, "Approved. They can add recipes the next time they open or reload the site."));
  document.querySelectorAll("#joinlist [data-no]").forEach(b => b.onclick = () => { if (confirm("Decline this request?")) act("decline_join", { request_id: +b.dataset.no }, "Declined."); });
  document.querySelectorAll("[data-approver]").forEach(b => b.onclick = () => { const make = b.dataset.make === "true", who = b.dataset.approver;
    if (confirm(make ? `Make ${who} an approver? They'll be able to approve, decline and remove people.` : `Stop ${who} being an approver? They'll still be able to add and change recipes.`))
      act("set_approver", { member_email: who, make }, make ? "They're an approver now." : "They're no longer an approver."); });
  document.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => { if (confirm(`Take ${b.dataset.remove} off the family list? They'll still be able to read recipes.`)) act("remove_member", { member_email: b.dataset.remove }, "Removed."); });
};

{ const v = $("viewer"); if (v) v.addEventListener("click", () => v.close()); }
const current = () => RECIPES.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
const route = () => {
  const editId = SB && FAMILY && location.hash.startsWith("#edit/") ? decodeURIComponent(location.hash.slice(6)) : "";
  const fam = location.hash === "#family" && SB && ADMIN;
  const adding = !fam && ((location.hash === "#add" && canAdd()) || !!editId); const r = adding || fam ? null : current();
  $("home").hidden = !!r || adding || fam; $("detail").hidden = !r; $("add").hidden = !adding; $("familypage").hidden = !fam;
  fam ? familyPage() : adding ? addPage(editId) : r ? detail(r) : home(); window.scrollTo(0, 0);
};
addEventListener("hashchange", route);
load().then(route).catch(() => { $("count").textContent = "The recipes didn't load. Try again in a moment."; });
})();
