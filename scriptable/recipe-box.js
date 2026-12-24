// Recipe Box: a small Home Screen widget for the free Scriptable app.
// It shows the painted recipe tin and opens the family recipe site when tapped.
// If the picture can't load, it shows the last copy it saved, or a plain drawn tin.

const PICTURE = "https://raw.githubusercontent.com/ap380-msu/recipe-box/main/img/tin.jpg";
const SITE = "https://ap380-msu.github.io/recipe-box/";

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

function plainTin(widget) {
  const sky = new LinearGradient();
  sky.colors = [new Color("#3E8ED3"), new Color("#86C6EC"), new Color("#8CC152"), new Color("#4CAF50")];
  sky.locations = [0, 0.55, 0.7, 1];
  widget.backgroundGradient = sky;
  widget.addSpacer();
  const word = widget.addText("RECIPES");
  word.font = new Font("Georgia-Bold", 24);
  word.textColor = new Color("#C21F16");
  word.shadowColor = new Color("#F4D03F");
  word.shadowRadius = 1;
  word.centerAlignText();
  widget.addSpacer();
}

const widget = new ListWidget();
widget.url = SITE;
widget.setPadding(0, 0, 0, 0);
widget.refreshAfterDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

const picture = await getPicture();
if (picture) {
  widget.backgroundImage = picture;
} else {
  plainTin(widget);
}

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
