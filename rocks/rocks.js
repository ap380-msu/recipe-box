// Cool Rocks: the family's Torch Lake finds.
// Reads and saves through the same Supabase project as the Recipe Box (table "rocks", photo folder "rock-photos").
// Anyone can look. People on the family list can add, change and remove finds.
"use strict";

const CFG = window.COOL_ROCKS_CONFIG || {};
const KINDS = CFG.kinds && CFG.kinds.length ? CFG.kinds : ["Petoskey stone", "Other"];
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const p2 = n => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const today = () => { const t = new Date(); return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`; };
// "2026-07-14" -> "Jul 14, 2026". Read as a plain calendar day, so time zones can't move it.
const niceDate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? `${MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ""; };
const shortDate = d => { const m = /^(\d{4})-(\d{2})/.exec(d || ""); return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : ""; };
const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });

let SB = null, USER = null, FAMILY = false, MYREQUEST = null, DEMO = false;
let ROCKS = [];
let FILTER = { kind: "", by: "" };
let PHOTOS = [];          // photos in the add/edit form: { path } already saved, or { file, url } new
let REMOVED = [];         // saved photo paths taken out in the edit form, deleted once the find is saved

// ---------- Drawn stones ----------
// A small drawing of each kind, used when a find has no photo yet (and in the sample finds).
const rand = seed => { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const stoneSvg = (kind, seed) => {
  const r = rand(seed || kind), id = "s" + Math.floor(r() * 1e9);
  const rot = Math.floor(r() * 40 - 20);
  const shape = `<ellipse cx="50" cy="50" rx="${40 + r() * 6}" ry="${30 + r() * 6}" transform="rotate(${rot} 50 50)"/>`;
  let fill = "", base = "#8A8378";
  const k = String(kind || "").toLowerCase();
  if (k.includes("petoskey") || k.includes("favosite") || k.includes("charlevoix")) {
    const char = k.includes("charlevoix"), fav = k.includes("favosite");
    base = char ? "#D8D2C4" : fav ? "#A39A8B" : "#8F877B";
    const size = char ? 4.2 : fav ? 6 : 8.5, w = size * Math.sqrt(3), h = size * 1.5;
    for (let row = -1, y = 0; y < 110; row++, y = row * h) {
      for (let col = -1; col * w < 110; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0);
        const pts = [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 3 * i + Math.PI / 6; return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`; }).join(" ");
        const tone = char ? 205 + r() * 25 : fav ? 140 + r() * 30 : 120 + r() * 35;
        fill += `<polygon points="${pts}" fill="rgb(${tone + 8},${tone + 2},${tone - 10})" stroke="${char ? "#B7AE9C" : "#4A4339"}" stroke-width="${char ? .5 : .9}"/>`;
        if (!fav) fill += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(size * (char ? .25 : .22)).toFixed(1)}" fill="${char ? "#9C9280" : "#3A342C"}"/>`;
        if (!char && !fav) for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; fill += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + size * .7 * Math.cos(a)).toFixed(1)}" y2="${(y + size * .7 * Math.sin(a)).toFixed(1)}" stroke="#5A5246" stroke-width=".5"/>`; }
      }
    }
  } else if (k.includes("agate")) {
    base = "#B5532E";
    for (let i = 0; i < 9; i++) fill += `<ellipse cx="${48 + r() * 4}" cy="${50 + r() * 4}" rx="${40 - i * 4.2}" ry="${30 - i * 3.1}" fill="none" stroke="${i % 2 ? "#F1D9B8" : "#8E3A1E"}" stroke-width="${1.5 + r() * 2}" transform="rotate(${rot} 50 50)"/>`;
  } else if (k.includes("pudding")) {
    base = "#E6DFD4";
    for (let i = 0; i < 26; i++) fill += `<ellipse cx="${(r() * 100).toFixed(1)}" cy="${(r() * 100).toFixed(1)}" rx="${(2 + r() * 5).toFixed(1)}" ry="${(1.5 + r() * 4).toFixed(1)}" fill="${["#9E2B25", "#6B2C2A", "#3E3A36", "#C0623C"][i % 4]}"/>`;
  } else if (k.includes("glass")) {
    base = ["#7FB59A", "#6E9FC2", "#C9D9C8", "#8C6A3F"][Math.floor(r() * 4)];
    fill = `<ellipse cx="38" cy="38" rx="14" ry="8" fill="rgba(255,255,255,.35)"/>`;
  } else if (k.includes("fossil") || k.includes("crinoid")) {
    base = "#9C9486";
    for (let i = 0; i < 7; i++) { const cx = 20 + r() * 60, cy = 25 + r() * 50, rr = 3 + r() * 4; fill += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}" fill="#BDB4A3" stroke="#5E564A" stroke-width=".8"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rr / 3).toFixed(1)}" fill="#5E564A"/>`; }
  } else {
    for (let i = 0; i < 40; i++) fill += `<circle cx="${(r() * 100).toFixed(1)}" cy="${(r() * 100).toFixed(1)}" r="${(.5 + r()).toFixed(1)}" fill="rgba(255,255,255,.25)"/>`;
  }
  return `<svg viewBox="0 0 100 100" aria-hidden="true" class="drawn"><defs><clipPath id="${id}">${shape}</clipPath><radialGradient id="${id}g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
    <g clip-path="url(#${id})"><rect width="100" height="100" fill="${base}"/>${fill}<rect width="100" height="100" fill="url(#${id}g)"/></g></svg>`;
};

// ---------- Sample finds (demo mode) ----------
const SAMPLE = [
  { id: "demo-1", kind: "Petoskey stone", nickname: "The big one", found_by: "Andy", found_on: "2026-07-14", place: "North beach", size: "3 in", note: "Spotted it in the shallows after the storm. The pattern really shows when it's wet." },
  { id: "demo-2", kind: "Charlevoix stone", nickname: "", found_by: "Kids", found_on: "2026-07-15", place: "Sandbar", size: "1 in", note: "Tiny honeycomb, almost white." },
  { id: "demo-3", kind: "Petoskey stone", nickname: "Lucky", found_by: "Mom", found_on: "2026-07-16", place: "Dock", size: "", note: "" },
  { id: "demo-4", kind: "Puddingstone", nickname: "", found_by: "Andy", found_on: "2025-08-03", place: "North beach", size: "2 in", note: "" },
  { id: "demo-5", kind: "Favosite", nickname: "", found_by: "Kids", found_on: "2025-08-04", place: "Sandbar", size: "", note: "Thought it was a Petoskey at first." },
  { id: "demo-6", kind: "Beach glass", nickname: "Sea green", found_by: "Mom", found_on: "2025-08-05", place: "Dock", size: "", note: "" },
  { id: "demo-7", kind: "Petoskey stone", nickname: "", found_by: "Kids", found_on: "2025-08-06", place: "North beach", size: "", note: "" },
  { id: "demo-8", kind: "Agate", nickname: "", found_by: "Andy", found_on: "2024-07-20", place: "Gravel spot", size: "1 in", note: "Banded. Rare for this lake." },
].map(r => ({ ...r, photos: [], created_at: r.found_on + "T12:00:00Z" }));

// ---------- Supabase ----------
const sbOn = () => !!(CFG.supabaseUrl && CFG.supabaseKey);
const loadScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const photoUrl = path => !path ? "" : /^(blob:|https?:)/.test(path) ? path : SB ? SB.storage.from("rock-photos").getPublicUrl(path).data.publicUrl : "";
const sortRocks = list => list.sort((a, b) => (b.found_on || "").localeCompare(a.found_on || "") || (b.created_at || "").localeCompare(a.created_at || ""));
const reload = async () => {
  if (DEMO) { ROCKS = sortRocks(SAMPLE.slice()); return; }
  const { data, error } = await SB.from("rocks").select("*");
  if (error) throw error;
  ROCKS = sortRocks(data.map(d => ({ ...d, photos: Array.isArray(d.photos) ? d.photos : [] })));
};
const sbInit = async () => {
  if (!sbOn()) return false;
  try {
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
    SB = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } });
    const { data } = await SB.auth.getSession();
    await setUser(data && data.session);
    if (/[?&]code=/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
    SB.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      setTimeout(() => setUser(session).then(() => route()), 0);
    });
    return true;
  } catch (e) { SB = null; return false; }
};
const setUser = async session => {
  USER = (session && session.user) || null; FAMILY = false; MYREQUEST = null;
  if (USER) {
    try { localStorage.removeItem("cr_signin"); } catch (e) {}
    try { const { data } = await SB.rpc("is_family"); FAMILY = data === true; } catch (e) { FAMILY = false; }
    if (!FAMILY) { try { const { data } = await SB.from("join_requests").select("name,created_at").limit(1); MYREQUEST = (data && data[0]) || null; } catch (e) { MYREQUEST = null; } }
  }
  renderAuth();
};

// ---------- Signing in (same family list and emailed code as the Recipe Box) ----------
const signinPending = () => {
  try { const p = JSON.parse(localStorage.getItem("cr_signin") || "null"); if (p && p.email && Date.now() - p.at < 3600e3) return p; } catch (e) {}
  return null;
};
const renderAuth = () => {
  const box = $("auth"); if (!box) return;
  const add = $("addbtn"); if (add) add.hidden = !(FAMILY || DEMO);
  if (!SB) { box.hidden = !DEMO; box.innerHTML = DEMO ? `<span>Sample finds, for a look. Nothing here is saved.</span>` : ""; return; }
  box.hidden = false; box.classList.remove("open");
  if (USER) {
    box.innerHTML = `<span>Signed in as ${esc(USER.email || "")}${FAMILY ? "" : ", which isn't on the family list yet"}.</span> <button type="button" class="linkbtn" id="signout">Sign out</button>
      ${FAMILY ? "" : MYREQUEST ? `<div class="joinbox"><p>Thanks, ${esc(MYREQUEST.name)}. Your request to join is waiting for a family member to approve it. Once they do, reload this page.</p></div>`
        : `<div class="joinbox"><p>Ask to join and a family member can approve you. Then you can add finds.</p>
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
    try { localStorage.setItem("cr_signin", JSON.stringify({ email, at: Date.now() })); } catch (e2) {}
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
    try { localStorage.removeItem("cr_signin"); } catch (e2) {}
  };
  $("codeagain").onclick = () => {
    try { localStorage.removeItem("cr_signin"); } catch (e2) {}
    $("codeform").hidden = true; $("signinform").hidden = false; $("signinemail").focus();
  };
  if (pending) showCode(pending.email);
};

// ---------- Photos ----------
// Redrawing the photo on a canvas shrinks it to 1600 pixels and leaves behind the phone's hidden details,
// including where the photo was taken, so the page never shows anyone the family's location.
const shrinkPhoto = (file, max = 1600) => new Promise((ok, no) => {
  const img = new Image(); const url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : no(new Error("photo")), "image/jpeg", 0.85); };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error("That photo couldn't be read.")); };
  img.src = url;
});
const uploadPhoto = async (rockId, file, n) => {
  const blob = await shrinkPhoto(file); const path = `${rockId}/${Date.now()}-${n}.jpg`;
  const { error } = await SB.storage.from("rock-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error; return path;
};
const removePhotos = async paths => { if (SB && paths.length) { try { await SB.storage.from("rock-photos").remove(paths); } catch (e) {} } };
const thumb = (rock, cls = "") => rock.photos && rock.photos.length
  ? `<img class="${cls}" src="${esc(photoUrl(rock.photos[0]))}" alt="" loading="lazy">`
  : stoneSvg(rock.kind, rock.id);

// ---------- Pages ----------
const show = id => { for (const s of ["home", "detail", "add"]) $(s).hidden = s !== id; };
const title = r => r.nickname || r.kind || "A find";
const kindsPresent = () => { const seen = new Set(ROCKS.map(r => r.kind)); return [...KINDS.filter(k => seen.has(k)), ...[...seen].filter(k => k && !KINDS.includes(k)).sort()]; };
const findersPresent = () => [...new Set(ROCKS.map(r => (r.found_by || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const renderHome = () => {
  show("home"); document.title = "Cool Rocks";
  const pets = ROCKS.filter(r => /petoskey/i.test(r.kind || "")).length;
  const people = findersPresent().length;
  $("count").textContent = !ROCKS.length ? "No finds yet." : [plural(ROCKS.length, "find", "finds"), pets ? plural(pets, "Petoskey stone", "Petoskey stones") : "", people > 1 ? plural(people, "finder", "finders") : ""].filter(Boolean).join(" · ");
  const kinds = kindsPresent(), finders = findersPresent();
  if (FILTER.kind && !kinds.includes(FILTER.kind)) FILTER.kind = "";
  if (FILTER.by && !finders.includes(FILTER.by)) FILTER.by = "";
  const chip = (group, value, label) => `<button type="button" class="chip" data-group="${group}" data-value="${esc(value)}" aria-pressed="${FILTER[group] === value}">${esc(label)}</button>`;
  $("cats").innerHTML = kinds.length > 1 ? chip("kind", "", "All") + kinds.map(k => chip("kind", k, k)).join("") : "";
  $("people").innerHTML = finders.length > 1 ? `<span class="peoplelabel">Found by</span>` + chip("by", "", "Anyone") + finders.map(f => chip("by", f, f)).join("") : "";
  $("people").hidden = finders.length < 2;
  for (const b of document.querySelectorAll(".chip")) b.onclick = () => { FILTER[b.dataset.group] = b.dataset.value; renderHome(); };
  const list = ROCKS.filter(r => (!FILTER.kind || r.kind === FILTER.kind) && (!FILTER.by || (r.found_by || "").trim() === FILTER.by));
  $("list").innerHTML = list.length ? list.map(r => `<a class="rock" href="#r/${encodeURIComponent(r.id)}">
      <div class="pic">${thumb(r)}</div>
      <div class="info"><span class="kind">${esc(r.kind || "")}</span><h2>${esc(title(r))}</h2>
      <p>${esc([r.found_by, shortDate(r.found_on)].filter(Boolean).join(" · "))}${r.place ? `<br>${esc(r.place)}` : ""}</p></div></a>`).join("")
    : `<p class="empty">${ROCKS.length ? "No finds match. Tap All or Anyone to see them all." : (FAMILY || DEMO) ? "No finds yet. Tap Add to put in the first one." : "No finds yet."}</p>`;
  $("tip").textContent = "Petoskey stones show their pattern best wet, so snap the photo while it's still damp.";
};

const renderDetail = id => {
  const r = ROCKS.find(x => x.id === id);
  if (!r) { location.hash = ""; return; }
  show("detail"); document.title = `${title(r)} · Cool Rocks`;
  const pics = r.photos.length ? r.photos.map((p, i) => `<button type="button" class="slide" data-full="${esc(photoUrl(p))}" aria-label="Photo ${i + 1} of ${r.photos.length}, full size"><img src="${esc(photoUrl(p))}" alt=""></button>`).join("")
    : `<div class="slide drawnslide">${stoneSvg(r.kind, r.id)}</div>`;
  const facts = [["Found by", r.found_by], ["When", niceDate(r.found_on)], ["Where", r.place], ["Size", r.size]].filter(f => f[1]);
  $("detail").innerHTML = `<header class="bar"><a class="round" href="#" aria-label="Back to all finds"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
      ${FAMILY || DEMO ? `<a class="pill" href="#edit/${encodeURIComponent(r.id)}">Edit</a>` : ""}</header>
    <div class="slides${r.photos.length > 1 ? " many" : ""}">${pics}</div>
    ${r.photos.length > 1 ? `<p class="small center">Swipe for more photos</p>` : ""}
    <span class="kind big">${esc(r.kind || "")}</span>
    <h1 class="findtitle">${esc(title(r))}</h1>
    ${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
    ${r.note ? `<p class="note">${esc(r.note)}</p>` : ""}`;
  for (const b of document.querySelectorAll(".slide[data-full]")) b.onclick = () => { const v = $("viewer"); v.querySelector("img").src = b.dataset.full; v.showModal ? v.showModal() : v.setAttribute("open", ""); };
};

// ---------- Add or change a find ----------
const renderForm = id => {
  if (!(FAMILY || DEMO)) { location.hash = ""; return; }
  const r = id ? ROCKS.find(x => x.id === id) : null;
  if (id && !r) { location.hash = ""; return; }
  show("add"); document.title = (r ? "Change a find" : "Add a find") + " · Cool Rocks";
  PHOTOS = r ? r.photos.map(path => ({ path })) : []; REMOVED = [];
  let myName = ""; try { myName = localStorage.getItem("cr_name") || ""; } catch (e) {}
  const places = [...new Set(ROCKS.map(x => (x.place || "").trim()).filter(Boolean))].sort();
  const names = findersPresent();
  const kindOpts = [...KINDS, ...(r && r.kind && !KINDS.includes(r.kind) ? [r.kind] : [])];
  $("addtitle").textContent = r ? "Change this find" : "Add a find";
  $("back").href = r ? `#r/${encodeURIComponent(r.id)}` : "#";
  $("fields").innerHTML = `
    <label>Photos <span class="small">up to 4. The first one shows on the list.</span></label>
    <div class="photorow" id="photorow"></div>
    <label class="addphoto"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8a4 4 0 1 0 0 8"/></svg>Add photos<input type="file" accept="image/*" multiple id="f_photos" hidden></label>
    <label for="f_kind">What is it? *</label>
    <select id="f_kind" required>${kindOpts.map(k => `<option${(r ? r.kind === k : k === KINDS[0]) ? " selected" : ""}>${esc(k)}</option>`).join("")}</select>
    <label for="f_nickname">Nickname <span class="small">like "The big one"</span></label>
    <input id="f_nickname" maxlength="60" value="${esc(r ? r.nickname || "" : "")}">
    <label for="f_by">Who found it?</label>
    <input id="f_by" maxlength="60" list="f_bylist" autocomplete="off" value="${esc(r ? r.found_by || "" : myName)}">
    <datalist id="f_bylist">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
    <label for="f_on">When</label>
    <input id="f_on" type="date" value="${esc(r ? r.found_on || "" : today())}">
    <label for="f_place">Where <span class="small">a beach or spot, like "Sandbar"</span></label>
    <input id="f_place" maxlength="80" list="f_placelist" autocomplete="off" value="${esc(r ? r.place || "" : "")}">
    <datalist id="f_placelist">${places.map(p => `<option value="${esc(p)}">`).join("")}</datalist>
    <label for="f_size">Size <span class="small">like "2 in"</span></label>
    <input id="f_size" maxlength="30" value="${esc(r ? r.size || "" : "")}">
    <label for="f_note">The story</label>
    <textarea id="f_note" rows="4" maxlength="2000">${esc(r ? r.note || "" : "")}</textarea>`;
  $("delete").hidden = !r; $("delete").dataset.armed = ""; $("delete").textContent = "Remove this find";
  $("addsend").textContent = r ? "Save changes" : "Add this find";
  $("addmsg").textContent = "";
  drawPhotoRow();
  $("f_photos").onchange = e => {
    for (const file of e.target.files) if (PHOTOS.length < 4) PHOTOS.push({ file, url: URL.createObjectURL(file) });
    if (e.target.files.length && PHOTOS.length >= 4) $("addmsg").textContent = "A find can have 4 photos.";
    e.target.value = ""; drawPhotoRow();
  };
  $("addform").onsubmit = ev => { ev.preventDefault(); saveFind(r); };
  $("delete").onclick = () => deleteFind(r);
};
const drawPhotoRow = () => {
  $("photorow").innerHTML = PHOTOS.map((p, i) => `<div class="ph"><img src="${esc(p.url || photoUrl(p.path))}" alt="Photo ${i + 1}">
    <button type="button" class="x" data-i="${i}" aria-label="Take out photo ${i + 1}"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    ${i ? `<button type="button" class="first" data-i="${i}">Show first</button>` : ""}</div>`).join("");
  for (const b of document.querySelectorAll("#photorow .x")) b.onclick = () => { const [p] = PHOTOS.splice(+b.dataset.i, 1); if (p.path) REMOVED.push(p.path); drawPhotoRow(); };
  for (const b of document.querySelectorAll("#photorow .first")) b.onclick = () => { const [p] = PHOTOS.splice(+b.dataset.i, 1); PHOTOS.unshift(p); drawPhotoRow(); };
  const add = document.querySelector(".addphoto"); if (add) add.hidden = PHOTOS.length >= 4;
};
const readForm = () => ({
  kind: $("f_kind").value, nickname: $("f_nickname").value.trim() || null, found_by: $("f_by").value.trim() || null,
  found_on: $("f_on").value || null, place: $("f_place").value.trim() || null, size: $("f_size").value.trim() || null, note: $("f_note").value.trim() || null,
});
const saveFind = async r => {
  const msg = $("addmsg"), btn = $("addsend"); const row = readForm();
  if (row.found_by) { try { localStorage.setItem("cr_name", row.found_by); } catch (e) {} }
  if (DEMO) {
    const id = r ? r.id : newId();
    const photos = PHOTOS.map(p => p.path || p.url);
    const rock = { ...(r || {}), ...row, id, photos, created_at: r ? r.created_at : new Date().toISOString() };
    if (r) Object.assign(r, rock); else SAMPLE.push(rock);
    await reload(); location.hash = `#r/${encodeURIComponent(id)}`; return;
  }
  btn.disabled = true; msg.textContent = PHOTOS.some(p => p.file) ? "Saving the photos…" : "Saving…";
  try {
    const id = r ? r.id : newId(); const paths = [];
    let n = 0; for (const p of PHOTOS) paths.push(p.path || await uploadPhoto(id, p.file, n++));
    const full = { ...row, photos: paths };
    const res = r ? await SB.from("rocks").update({ ...full, updated_at: new Date().toISOString() }).eq("id", id).select()
                  : await SB.from("rocks").insert({ ...full, id }).select();
    if (res.error) throw res.error;
    if (!res.data || !res.data.length) throw new Error("the family list didn't allow it. Sign out and in again, then try once more.");
    await removePhotos(REMOVED);
    for (const p of PHOTOS) if (p.url) URL.revokeObjectURL(p.url);
    await reload(); location.hash = `#r/${encodeURIComponent(id)}`;
  } catch (e) { msg.textContent = "That didn't save: " + (e.message || e); }
  btn.disabled = false;
};
const deleteFind = async r => {
  if (!r) return;
  // Two taps instead of a pop-up question, so it works the same everywhere.
  const b = $("delete");
  if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = `Tap again to remove "${title(r)}" and its photos for good`; return; }
  if (DEMO) { const i = SAMPLE.findIndex(x => x.id === r.id); if (i >= 0) SAMPLE.splice(i, 1); await reload(); location.hash = ""; return; }
  const { error } = await SB.from("rocks").delete().eq("id", r.id);
  if (error) { $("addmsg").textContent = "That didn't remove: " + error.message; return; }
  await removePhotos(r.photos); await reload(); location.hash = "";
};

// ---------- Routing ----------
const route = () => {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("r/")) return renderDetail(h.slice(2));
  if (h === "add") return renderForm(null);
  if (h.startsWith("edit/")) return renderForm(h.slice(5));
  renderHome();
  renderAuth();
};

(async () => {
  $("links").innerHTML = (CFG.links || []).map(l => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join(" · ");
  const v = $("viewer"); v.querySelector("button").onclick = () => v.close ? v.close() : v.removeAttribute("open");
  v.onclick = e => { if (e.target === v) v.close(); };
  DEMO = /[?&]demo\b/.test(location.search) || !sbOn();
  if (!DEMO && !(await sbInit())) { $("count").textContent = "The finds couldn't load. Check the connection and reload."; return; }
  try { await reload(); } catch (e) {
    $("count").textContent = /rocks|relation|schema cache/i.test(e.message || "") ? "The finds table isn't set up yet." : "The finds couldn't load. Reload to try again.";
    renderAuth(); return;
  }
  window.addEventListener("hashchange", route);
  route();
})();
