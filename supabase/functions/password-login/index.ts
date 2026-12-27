// Signs a family member in with a username and password, for torchwire.org, Cool Rocks and the Recipe Box.
// The pages send the username and password here; this looks up the account's email (which the pages
// never see), asks Supabase's own sign-in to check the password, and hands back the sign-in.
// Signing in with an email address and password doesn't come here; the pages ask Supabase directly.
//
// Needs supabase/7-accounts.sql to have been run. Uses the project's secret key, which Supabase gives
// every function on its own. Deployed without Supabase's built-in token check, because the person isn't
// signed in yet.

const ORIGINS = ["https://torchwire.org", "https://www.torchwire.org", "https://recipes.torchwire.org", "https://ap380-msu.github.io"];
const NAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const NO_MATCH = "That username and password don't match.";

const cors = (req: Request) => {
  const origin = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};
const reply = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

// Supabase hands functions their keys under newer names (lists of keys) and older ones; take whichever is there.
const fromList = (name: string) => {
  try { const v = JSON.parse(Deno.env.get(name) || "{}"); return String(v.default || Object.values(v)[0] || ""); } catch { return ""; }
};
const secretKey = () => Deno.env.get("LOGIN_SECRET_KEY") || fromList("SUPABASE_SECRET_KEYS") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const publicKey = (req: Request) => fromList("SUPABASE_PUBLISHABLE_KEYS") || Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
const keyHeaders = (key: string) => ({ apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) });

const rpc = async (fn: string, username: string) => {
  const key = secretKey();
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { ...keyHeaders(key), "Content-Type": "application/json" },
    body: JSON.stringify({ p_username: username }),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(req, 405, { error: "Use POST." });

  let body: { username?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return reply(req, 400, { error: "Send a username and password." }); }
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!username || !password || password.length > 200) return reply(req, 400, { error: "Type your username and password." });
  if (!NAME.test(username)) return reply(req, 401, { error: NO_MATCH });

  try {
    if (!(await rpc("login_allowed", username))) {
      return reply(req, 429, { error: "Too many tries. Wait 15 minutes, or sign in with an emailed code." });
    }
    const email = await rpc("login_email_for", username);
    if (!email) { await rpc("login_failed", username); return reply(req, 401, { error: NO_MATCH }); }

    const fwd = req.headers.get("x-forwarded-for");
    const t = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { ...keyHeaders(publicKey(req)), "Content-Type": "application/json", ...(fwd ? { "X-Forwarded-For": fwd } : {}) },
      body: JSON.stringify({ email, password }),
    });
    if (t.status === 429) return reply(req, 429, { error: "Too many tries. Wait a few minutes, or sign in with an emailed code." });
    if (!t.ok) { await rpc("login_failed", username); return reply(req, 401, { error: NO_MATCH }); }
    const s = await t.json();
    await rpc("login_worked", username);
    return reply(req, 200, { access_token: s.access_token, refresh_token: s.refresh_token });
  } catch (e) {
    console.error(e);
    return reply(req, 500, { error: "Sign-in isn't working right now. Try the emailed code instead." });
  }
});
