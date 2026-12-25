// Recipe Box: a Home Screen widget for the free Scriptable app.
// It shows the painted recipe tin. Tapping it opens the family recipe site in Safari, not Scriptable.
// The small widget is the tin alone. The medium widget adds two buttons: Browse recipes (the site) and Add a recipe (the site's add page).
// If the tin picture can't load, the widget shows the last copy it saved, or a plain drawn tin.

const PICTURE = "https://raw.githubusercontent.com/ap380-msu/recipe-box/main/img/tin.jpg";
const SITE = "https://ap380-msu.github.io/recipe-box/";
const ADD = SITE + "#add";

// ---------- The widget ----------
const files = FileManager.local();
const saved = files.joinPath(files.documentsDirectory(), "recipe-box-tin.jpg");

async function getPicture() {
  try {
    const request = new Request(PICTURE);
    request.timeoutInterval = 10;
    const picture = await request.loadImage();
    files.writeImage(saved, picture);
    return picture;
  } catch (e) {
    return files.fileExists(saved) ? files.readImage(saved) : null;
  }
}

function plainTin(target) {
  const sky = new LinearGradient();
  sky.colors = [new Color("#3E8ED3"), new Color("#86C6EC"), new Color("#8CC152"), new Color("#4CAF50")];
  sky.locations = [0, 0.55, 0.7, 1];
  target.backgroundGradient = sky;
  target.addSpacer();
  const word = target.addText("RECIPES");
  word.font = new Font("Georgia-Bold", 24);
  word.textColor = new Color("#C21F16");
  word.shadowColor = new Color("#F4D03F");
  word.shadowRadius = 1;
  word.centerAlignText();
  target.addSpacer();
}

function button(stack, label, url) {
  const b = stack.addStack();
  b.url = url;
  b.backgroundColor = new Color("#F6EED8");
  b.cornerRadius = 10;
  b.setPadding(8, 10, 8, 10);
  b.addSpacer();
  const t = b.addText(label);
  t.font = Font.boldRoundedSystemFont(14);
  t.textColor = new Color("#B8302A");
  b.addSpacer();
}

async function buildWidget() {
  const picture = await getPicture();
  const w = new ListWidget();
  w.refreshAfterDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  w.url = SITE;
  if (config.widgetFamily === "medium" || config.widgetFamily === "large") {
    w.backgroundColor = new Color("#B8302A");
    w.setPadding(10, 10, 10, 10);
    const row = w.addStack();
    row.centerAlignContent();
    const art = row.addStack();
    art.size = new Size(130, 130);
    art.cornerRadius = 12;
    art.url = SITE;
    if (picture) art.backgroundImage = picture; else plainTin(art);
    row.addSpacer(12);
    const side = row.addStack();
    side.layoutVertically();
    const title = side.addText("Family Recipe Box");
    title.font = Font.boldRoundedSystemFont(16);
    title.textColor = new Color("#F6EED8");
    side.addSpacer(10);
    button(side, "Browse recipes", SITE);
    side.addSpacer(8);
    button(side, "Add a recipe", ADD);
  } else {
    w.setPadding(0, 0, 0, 0);
    if (picture) w.backgroundImage = picture; else plainTin(w);
  }
  return w;
}

// ---------- In the app ----------
// Running the script by hand (or from a widget set to run it) opens the recipe site in Safari.
if (config.runsInWidget) {
  Script.setWidget(await buildWidget());
} else {
  Safari.open(SITE);
}
Script.complete();
