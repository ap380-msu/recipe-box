// Add Recipe: a Scriptable script for the family Recipe Box.
// Run it in the Scriptable app, or add it as a small widget and tap the widget.
// It shows a recipe card to fill in, then sends it to the family's Google Form.
// The form puts it in the Recipe Box sheet, and the recipe site shows it within a few minutes.

const FORM = "https://docs.google.com/forms/d/e/1FAIpQLSf4Tb5gzzptZUF6Se_yMYe8OT269hGPdAmwzGrPSRFaJd1LAA";
const SITE = "https://ap380-msu.github.io/recipe-box/";

// Each box on the card, and the form question it fills in.
const FIELDS = [
  { key: "name", label: "Name", entry: "entry.2069364743", required: true },
  { key: "blurb", label: "Short description", entry: "entry.914184594", max: 60, hint: "60 letters at most" },
  { key: "source", label: "Source", entry: "entry.565617077", hint: "Grandma's card, a cookbook, a website" },
  { key: "sourceLink", label: "Source link", entry: "entry.1717299307", hint: "https://…" },
  { key: "oven", label: "Oven", entry: "entry.1761530464", hint: "350°F" },
  { key: "time", label: "Time", entry: "entry.123604372", hint: "45 min" },
  { key: "serves", label: "Serves", entry: "entry.697999563" },
  { key: "makes", label: "Makes", entry: "entry.2049221921" },
  { key: "ingredients", label: "Ingredients", entry: "entry.969304919", required: true, long: true, hint: "One per line, like 2 cups | flour" },
  { key: "steps", label: "Steps", entry: "entry.865095441", required: true, long: true, hint: "One step per line" },
  { key: "cardNote", label: "Card note", entry: "entry.108158636", long: true },
  { key: "batchTitle", label: "Batch title", entry: "entry.2131421118", hint: "Double batch", extra: true },
  { key: "batchIngredients", label: "Batch ingredients", entry: "entry.1404479604", long: true, extra: true },
  { key: "batchSteps", label: "Batch steps", entry: "entry.878529562", long: true, extra: true },
];

// ---------- The widget: a small card that opens this script ----------
function addWidget() {
  const w = new ListWidget();
  w.backgroundColor = new Color("#B8302A");
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  w.setPadding(12, 12, 12, 12);
  const plus = w.addText("+");
  plus.font = Font.boldRoundedSystemFont(40);
  plus.textColor = new Color("#F6EED8");
  w.addSpacer();
  const t = w.addText("Add a recipe");
  t.font = Font.boldRoundedSystemFont(16);
  t.textColor = new Color("#F6EED8");
  const s = w.addText("Family Recipe Box");
  s.font = Font.systemFont(11);
  s.textColor = new Color("#F6EED8", 0.8);
  return w;
}

// ---------- The card to fill in ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function cardHtml() {
  const box = f => {
    const attrs = `id="${f.key}" ${f.required ? "required" : ""} ${f.max ? `maxlength="${f.max}"` : ""} placeholder="${esc(f.hint || "")}"`;
    return `<label>${esc(f.label)}${f.required ? " *" : ""}</label>` + (f.long ? `<textarea ${attrs} rows="5"></textarea>` : `<input ${attrs}>`);
  };
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0; background: #B8302A; font: 16px -apple-system, sans-serif; color: #1F2A6B; }
  .card { background: #F6EED8; margin: 16px; padding: 18px; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
  h1 { margin: 0 0 4px; font-size: 24px; color: #B8302A; }
  p.small { margin: 0 0 12px; font-size: 13px; color: #555; }
  label { display: block; margin: 14px 0 4px; font-weight: 600; }
  input, textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 8px; border: 1px solid #C9BFA5; border-radius: 4px; background: #FFFDF6; color: #1F2A6B; }
  details { margin-top: 16px; } summary { font-weight: 600; color: #B8302A; }
  .row { display: flex; gap: 10px; margin-top: 20px; }
  button { flex: 1; font: inherit; font-weight: 600; padding: 12px; border: 0; border-radius: 6px; }
  #send { background: #B8302A; color: #fff; } #cancel { background: #E2D8BE; color: #1F2A6B; }
  #msg { margin-top: 14px; font-weight: 600; }
</style></head><body><div class="card">
  <h1>Add a recipe</h1><p class="small">Boxes with * are needed. Everything else is optional.</p>
  <form id="f">
    ${FIELDS.filter(f => !f.extra).map(box).join("")}
    <details><summary>Second batch (optional)</summary>${FIELDS.filter(f => f.extra).map(box).join("")}</details>
    <div class="row"><button type="button" id="cancel">Cancel</button><button type="submit" id="send">Add recipe</button></div>
    <div id="msg"></div>
  </form>
</div></body></html>`;
}

// Waits on the card until the person taps Add recipe or Cancel.
const WAIT_JS = `
  const keys = ${JSON.stringify(FIELDS.map(f => f.key))};
  document.getElementById("cancel").onclick = () => completion(null);
  document.getElementById("f").onsubmit = e => {
    e.preventDefault();
    const data = {};
    for (const k of keys) data[k] = document.getElementById(k).value.trim();
    document.getElementById("send").disabled = true;
    document.getElementById("msg").textContent = "Sending…";
    completion(JSON.stringify(data));
  };
`;

async function send(data) {
  const body = FIELDS.filter(f => data[f.key]).map(f => encodeURIComponent(f.entry) + "=" + encodeURIComponent(data[f.key])).join("&");
  const req = new Request(FORM + "/formResponse");
  req.method = "POST";
  req.headers = { "Content-Type": "application/x-www-form-urlencoded" };
  req.body = body;
  req.timeoutInterval = 20;
  await req.loadString();
  const code = req.response && req.response.statusCode;
  if (code !== 200) throw new Error("The form answered " + code);
}

async function showCard() {
  const wv = new WebView();
  await wv.loadHTML(cardHtml());
  wv.present(false);
  const raw = await wv.evaluateJavaScript(WAIT_JS, true);
  if (!raw) return;
  const data = JSON.parse(raw);
  try {
    await send(data);
    await wv.evaluateJavaScript(`document.getElementById("msg").textContent = "Added. It shows on the site in a few minutes. You can close this card."; document.getElementById("f").reset();`);
  } catch (e) {
    await wv.evaluateJavaScript(`document.getElementById("send").disabled = false; document.getElementById("msg").textContent = ${JSON.stringify("That didn't go through (" + e.message + "). Check the connection and tap Add recipe again, or use the Google Form: " + FORM + "/viewform")};`);
    // Let them try again on the same card.
    const again = await wv.evaluateJavaScript(WAIT_JS, true);
    if (again) { try { await send(JSON.parse(again)); await wv.evaluateJavaScript(`document.getElementById("msg").textContent = "Added. You can close this card."; document.getElementById("f").reset();`); } catch (e2) { await wv.evaluateJavaScript(`document.getElementById("msg").textContent = "Still didn't go through. Try the Google Form instead.";`); } }
  }
}

if (config.runsInWidget) {
  Script.setWidget(addWidget());
} else {
  await showCard();
}
Script.complete();
