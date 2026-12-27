// Torchwire sign-in, shared by torchwire.org, Cool Rocks (torchwire.org/rocks) and the Recipe Box
// (recipes.torchwire.org). The same file is copied into both repositories; keep the copies the same.
//
// - One sign-in for every torchwire.org page: it's kept in a cookie for .torchwire.org instead of each
//   site's own storage. (A phone's home screen icon still keeps its own, so it signs in once by itself.)
// - Sign in with a username or email, and a password. The emailed code still works, for a first sign-in
//   and for a forgotten password.
// - People signed in before this keep their sign-in: the old one is moved into the cookie the first time.
//
// Needs supabase-js loaded first (window.supabase). Uses the .auth, .btn, .small and .linkbtn styles of the
// page it's on.
window.TWAuth = (() => {
  const KEY = "tw-auth";
  const DOMAIN = /(^|\.)torchwire\.org$/.test(location.hostname) ? ".torchwire.org" : "";
  const CHUNK = 3000;          // cookies hold about 4,000 characters each, so a sign-in is split across a few
  const YEAR = 400 * 86400;    // browsers cap cookies at 400 days; Safari keeps script cookies 7 days past the last visit
  const MIN_PW = 10;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- Where the sign-in is kept ----------
  const jar = () => {
    const out = {};
    for (const part of document.cookie.split(";")) {
      const i = part.indexOf("="); if (i < 0) continue;
      const k = part.slice(0, i).trim(); if (k) out[k] = part.slice(i + 1).trim();
    }
    return out;
  };
  const put = (name, value, maxAge) => {
    document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax` +
      (location.protocol === "https:" ? "; Secure" : "") + (DOMAIN ? `; Domain=${DOMAIN}` : "");
  };
  const parts = (all, key) => { const n = []; for (let i = 0; `${key}.${i}` in all; i++) n.push(`${key}.${i}`); return n; };
  const storage = {
    getItem(key) {
      const all = jar(); const names = parts(all, key);
      if (!names.length) return null;
      try { return decodeURIComponent(names.map(n => all[n]).join("")); } catch (e) { return null; }
    },
    setItem(key, value) {
      const enc = encodeURIComponent(value); const all = jar(); const old = parts(all, key);
      const n = Math.max(1, Math.ceil(enc.length / CHUNK));
      for (let i = 0; i < n; i++) put(`${key}.${i}`, enc.slice(i * CHUNK, (i + 1) * CHUNK), YEAR);
      for (let i = n; i < old.length; i++) put(`${key}.${i}`, "", 0);
    },
    removeItem(key) { for (const n of parts(jar(), key)) put(n, "", 0); },
  };

  // Before this, each site kept its own sign-in in its own storage. Move it over once, so nobody is signed out.
  const moveOldSignIn = url => {
    try {
      const ref = new URL(url).hostname.split(".")[0];
      const oldKey = `sb-${ref}-auth-token`;
      const old = localStorage.getItem(oldKey);
      if (old && !storage.getItem(KEY)) storage.setItem(KEY, old);
      if (old) localStorage.removeItem(oldKey);
      localStorage.removeItem(`${oldKey}-code-verifier`);
    } catch (e) { /* private browsing and the like: they'll just sign in */ }
  };

  let CFG = null;
  const client = (url, key) => {
    CFG = { url, key };
    moveOldSignIn(url);
    return window.supabase.createClient(url, key, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storage, storageKey: KEY },
    });
  };

  // ---------- Signing in ----------
  const passwordSignIn = async (SB, login, password) => {
    login = String(login || "").trim();
    if (login.includes("@")) {
      const { error } = await SB.auth.signInWithPassword({ email: login, password });
      return error ? (/invalid login/i.test(error.message) ? "That email and password don't match." : error.message) : "";
    }
    let r, j = {};
    try {
      r = await fetch(`${CFG.url}/functions/v1/password-login`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.key },
        body: JSON.stringify({ username: login.toLowerCase(), password }),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { return "Sign-in couldn't be reached. Check your connection, or use your email address instead."; }
    if (!r.ok || !j.access_token) return j.error || "That didn't work. Try your email address instead.";
    const { error } = await SB.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
    return error ? error.message : "";
  };

  // Your username, or null if you haven't picked one. undefined if usernames aren't set up yet (7-accounts.sql not run).
  const username = async (SB, user) => {
    if (!user) return null;
    try {
      const { data, error } = await SB.from("profiles").select("username").eq("user_id", user.id).maybeSingle();
      if (error) return undefined;
      return (data && data.username) || null;
    } catch (e) { return undefined; }
  };

  // A code sign-in from "Forgot your password?" asks for a new password next. Kept for an hour.
  const RESET = "tw_reset", PENDING = "tw_signin", SKIP = "tw_later";
  const flag = (k, v) => { try { if (v === undefined) { const p = JSON.parse(localStorage.getItem(k) || "null"); return p && Date.now() - p.at < 3600e3 ? p : null; }
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify({ ...v, at: Date.now() })); } catch (e) { return null; } };
  const resetWanted = () => !!flag(RESET);

  const style = () => {
    if ($("tw-style")) return;
    const s = document.createElement("style"); s.id = "tw-style";
    s.textContent = ".auth .tw-alt{display:block;min-height:40px;margin-top:4px;color:var(--soft)}" +
      ".auth .tw-pw{position:relative}.auth .tw-pw input{padding-right:64px}.auth .tw-show{position:absolute;right:12px;top:4px;min-height:36px;font-size:13px;color:var(--soft)}" +
      ".auth .tw-acct{margin-top:10px;padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--line);max-width:400px}" +
      ".auth .tw-acct p{margin:0 0 8px;color:var(--text)}.auth .tw-acct input{background:var(--bg)}" +
      ".auth .tw-acct form{margin:0}.auth .tw-acct form+form{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}";
    document.head.appendChild(s);
  };
  const pwField = (id, label, auto) => `<label for="${id}">${label}</label><div class="tw-pw"><input id="${id}" type="password" autocomplete="${auto}" required maxlength="200">` +
    `<button type="button" class="linkbtn tw-show" data-show="${id}">Show</button></div>`;
  const wireShow = box => box.querySelectorAll("[data-show]").forEach(b => b.onclick = () => {
    const i = $(b.dataset.show); const show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; });

  // The signed-out sign-in box. opts.label is the button that opens it.
  const signInForm = (box, SB, opts = {}) => {
    style();
    box.innerHTML = `<button type="button" class="linkbtn" id="tw-open">${esc(opts.label || "Family sign in")}</button>
      <form id="tw-pwform" hidden><label for="tw-login">Username or email</label>
        <input id="tw-login" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="200">
        ${pwField("tw-password", "Password", "current-password")}
        <button class="btn" type="submit">Sign in</button><span class="small" id="tw-pwmsg" role="status"></span>
        <button type="button" class="linkbtn tw-alt" id="tw-forgot">Forgot your password, or first time here? Email me a code</button></form>
      <form id="tw-emailform" hidden><label for="tw-email">Your email</label><input id="tw-email" type="email" autocomplete="email" required>
        <button class="btn" type="submit">Email me a sign-in code</button><span class="small" id="tw-emailmsg" role="status"></span>
        <button type="button" class="linkbtn tw-alt" id="tw-backpw">Sign in with a password instead</button></form>
      <form id="tw-codeform" hidden><label for="tw-code">Code from the email</label><input id="tw-code" inputmode="numeric" autocomplete="one-time-code" maxlength="14" required>
        <button class="btn" type="submit">Sign in</button><span class="small" id="tw-codemsg" role="status"></span>
        <button type="button" class="linkbtn tw-alt" id="tw-codeagain">Use a different email or send a new code</button></form>`;
    wireShow(box);
    const forms = ["tw-pwform", "tw-emailform", "tw-codeform"];
    const show = id => { forms.forEach(f => $(f).hidden = f !== id); box.classList.toggle("open", !!id); };
    const showCode = email => { show("tw-codeform"); $("tw-codemsg").textContent = `We emailed a code to ${email}. Type it here, or open the email's link in this browser.`; };
    $("tw-open").onclick = () => {
      if (forms.some(f => !$(f).hidden)) { show(null); return; }
      const p = flag(PENDING); if (p) { showCode(p.email); $("tw-code").focus(); return; }
      show("tw-pwform"); $("tw-login").focus();
    };
    $("tw-pwform").onsubmit = async e => {
      e.preventDefault(); const msg = $("tw-pwmsg"); msg.textContent = "Signing in…";
      const err = await passwordSignIn(SB, $("tw-login").value, $("tw-password").value);
      msg.textContent = err; if (!err) flag(RESET, null);
    };
    $("tw-forgot").onclick = () => { show("tw-emailform"); const l = $("tw-login").value.trim(); if (l.includes("@")) $("tw-email").value = l; $("tw-email").focus(); };
    $("tw-backpw").onclick = () => { show("tw-pwform"); $("tw-login").focus(); };
    $("tw-emailform").onsubmit = async e => {
      e.preventDefault(); const msg = $("tw-emailmsg"); const email = $("tw-email").value.trim(); msg.textContent = "Sending…";
      const { error } = await SB.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
      if (error) { msg.textContent = "That email couldn't be sent: " + error.message; return; }
      flag(PENDING, { email }); flag(RESET, {}); showCode(email); $("tw-code").focus();
    };
    $("tw-codeform").onsubmit = async e => {
      e.preventDefault(); const p = flag(PENDING); const msg = $("tw-codemsg");
      const token = $("tw-code").value.replace(/\D/g, "");
      if (!p) { msg.textContent = "That code has run out. Send a new one."; return; }
      if (token.length < 6) { msg.textContent = "The code is the 6 or more numbers in the email."; return; }
      msg.textContent = "Checking…";
      const { error } = await SB.auth.verifyOtp({ email: p.email, token, type: "email" });
      if (error) { msg.textContent = "That code didn't work. Check it against the newest email, or send a new one."; return; }
      flag(PENDING, null);
    };
    $("tw-codeagain").onclick = () => { flag(PENDING, null); show("tw-emailform"); $("tw-email").focus(); };
    // Leaving for the Mail app can reload a home screen app, so reopen the code box where it was.
    const p = flag(PENDING); if (p) showCode(p.email);
  };

  // Your username and password. mode: "setup" (no username yet), "reset" (after a forgotten password) or "edit".
  const accountForm = (el, SB, { name, mode = "edit", user, onDone } = {}) => {
    style();
    const pwPart = (title, btn) => `<form id="tw-setpw">${title ? `<p>${title}</p>` : ""}
      ${pwField("tw-new", "New password", "new-password")}${pwField("tw-new2", "New password again", "new-password")}
      <button class="btn" type="submit">${btn}</button><span class="small" id="tw-setpwmsg" role="status"></span></form>`;
    if (mode === "setup") {
      el.innerHTML = `<div class="tw-acct"><form id="tw-setup"><p>Pick a username and password, so you can sign in without waiting for an email.</p>
        <label for="tw-uname">Username</label><input id="tw-uname" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="30">
        ${pwField("tw-new", "Password", "new-password")}${pwField("tw-new2", "Password again", "new-password")}
        <button class="btn" type="submit">Save</button><span class="small" id="tw-setupmsg" role="status">At least ${MIN_PW} characters. A few words strung together works well.</span>
        <button type="button" class="linkbtn tw-alt" id="tw-later">Not now</button></form></div>`;
    } else if (mode === "reset") {
      el.innerHTML = `<div class="tw-acct">${pwPart("You're signed in. Set a new password for next time.", "Save new password")}
        <button type="button" class="linkbtn tw-alt" id="tw-later">Not now</button></div>`;
    } else {
      el.innerHTML = `<div class="tw-acct"><form id="tw-setname"><label for="tw-uname">Username</label>
        <input id="tw-uname" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="30" value="${esc(name || "")}">
        <button class="btn" type="submit">Save username</button><span class="small" id="tw-setnamemsg" role="status"></span></form>
        ${pwPart("", "Change password")}<button type="button" class="linkbtn tw-alt" id="tw-later">Close</button></div>`;
    }
    wireShow(el);
    const checkPw = () => {
      const a = $("tw-new").value, b = $("tw-new2").value;
      if (a.length < MIN_PW) return `Use at least ${MIN_PW} characters.`;
      if (a !== b) return "The two passwords aren't the same.";
      return "";
    };
    const savePw = async () => {
      const { error } = await SB.auth.updateUser({ password: $("tw-new").value });
      if (!error) { flag(RESET, null); return ""; }
      if (/different from the old/i.test(error.message)) return "That's already your password. Pick a new one.";
      if (/reauth/i.test(error.message)) return "For safety, sign out and back in with an emailed code, then change it.";
      return error.message;
    };
    const saveName = async () => {
      const { data, error } = await SB.rpc("set_my_username", { new_name: $("tw-uname").value });
      return error ? error.message : { name: data };
    };
    const done = n => { flag(RESET, null); if (onDone) onDone(n); };
    if ($("tw-later")) $("tw-later").onclick = () => {
      flag(RESET, null); if (mode === "setup" && user) flag(SKIP, { id: user.id });
      el.innerHTML = ""; if (onDone) onDone(); };
    if ($("tw-setup")) $("tw-setup").onsubmit = async e => {
      e.preventDefault(); const msg = $("tw-setupmsg");
      const u = $("tw-uname").value.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) { msg.textContent = "Usernames are 3 to 30 letters or numbers, and can have . - or _ after the first one."; return; }
      const bad = checkPw(); if (bad) { msg.textContent = bad; return; }
      msg.textContent = "Saving…";
      const r = await saveName(); if (typeof r === "string") { msg.textContent = r; return; }
      const err = await savePw(); if (err) { msg.textContent = `Your username ${r.name} is saved, but the password isn't: ${err}`; return; }
      done(r.name);
    };
    if ($("tw-setname")) $("tw-setname").onsubmit = async e => {
      e.preventDefault(); const msg = $("tw-setnamemsg"); msg.textContent = "Saving…";
      const r = await saveName(); msg.textContent = typeof r === "string" ? r : `Saved. Sign in as ${r.name} from now on.`;
      if (typeof r !== "string" && onDone) onDone(r.name, true);
    };
    if ($("tw-setpw")) $("tw-setpw").onsubmit = async e => {
      e.preventDefault(); const msg = $("tw-setpwmsg");
      const bad = checkPw(); if (bad) { msg.textContent = bad; return; }
      msg.textContent = "Saving…";
      const err = await savePw(); if (err) { msg.textContent = err; return; }
      $("tw-new").value = $("tw-new2").value = "";
      msg.textContent = "Saved. Use the new password next time you sign in.";
      if (mode === "reset") setTimeout(() => done(), 1500); else flag(RESET, null);
    };
  };

  // "Not now" on picking a username waits two weeks before asking again on this phone or computer.
  const skipped = user => { try { const p = JSON.parse(localStorage.getItem(SKIP) || "null"); return !!(p && user && p.id === user.id && Date.now() - p.at < 14 * 86400e3); } catch (e) { return false; } };

  // The signed-in line's Account button. The page puts <span id="tw-who">, <button id="tw-account"> and
  // <div id="tw-acctbox"> in its sign-in box, then calls this. stayOpen: the box should stay open after (a join form shows).
  const wireAccount = (box, SB, user, name, { stayOpen = false } = {}) => {
    const el = $("tw-acctbox"), btn = $("tw-account");
    if (!el) return;
    if (name === undefined) { if (btn) btn.hidden = true; return; }   // usernames aren't set up yet
    const close = () => { el.innerHTML = ""; box.classList.toggle("open", stayOpen); };
    const open = mode => {
      accountForm(el, SB, { name, mode, user, onDone: (n, keep) => {
        if (n) { name = n; if ($("tw-who")) $("tw-who").textContent = n; }
        if (!keep) close();
      } });
      box.classList.add("open");
    };
    if (btn) btn.onclick = () => { if (el.innerHTML) close(); else open(name ? "edit" : "setup"); };
    if (name === null && !skipped(user)) open("setup");
    else if (name && resetWanted()) open("reset");
  };

  return { client, wireAccount, storage, passwordSignIn, username, signInForm, accountForm, resetWanted, esc, KEY };
})();
