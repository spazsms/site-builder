import { chromium } from "@playwright/test";
import path from "node:path";
import { serve } from "./serve.ts";
import { showStation, waitForModel, WEBGL_ARGS } from "./site.ts";
import { exportPublished, publishJsonFile, readTemplate } from "./templates.ts";

// `npm run poster [-- <template-id>]`: screenshots a template's model into the poster the
// no-WebGL fallback shows. The demo's comes from the built site (run `npm run build` first); any
// other template is exported first (`npm run poster -- <id> <viewpoint number>`, default the last).
// The shot is that viewpoint of the template's first scene, with the cards hidden, written next to
// the model as `<name>-poster.jpg`.
const id = process.argv[2] ?? "demo";
const assets = path.resolve(import.meta.dirname, "../apps/site/public/assets");

let root: string | undefined;
let section = "orbit";
let last = 5;
let clip = { x: 170, y: 280, width: 440, height: 200 };
let name = "kestrel";
if (id !== "demo") {
  const template = readTemplate(id);
  const scene = template.pages[0]!.sections.find((s) => s.type.startsWith("scene."))!;
  const list = (scene.props.stations ?? scene.props.milestones) as unknown[];
  const model = template.assets[(scene.props.model as { assetId: string }).assetId]!;
  section = scene.id;
  last = process.argv[3] ? Number(process.argv[3]) - 1 : list.length - 1;
  name = path.basename(model.url, path.extname(model.url));
  // In a 1280 x 800 viewport a journey's chase camera holds the model right of centre (cards on
  // the left); a reveal's first section settles it in the middle.
  clip =
    scene.type === "scene.reveal"
      ? { x: 290, y: 150, width: 700, height: 500 }
      : { x: 600, y: 330, width: 600, height: 300 };
  const dir = path.join(import.meta.dirname, "results/poster", id);
  await publishJsonFile(id, path.join(dir, "data"));
  if (exportPublished("json-file", path.join(dir, "site"), path.join(dir, "data")) !== 0) {
    process.exit(1);
  }
  root = path.join(dir, "site");
}

const server = serve(3101, root);
const browser = await chromium.launch({ args: WEBGL_ARGS });
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await page.goto("http://127.0.0.1:3101/");
await waitForModel(page, section);
await showStation(page, section, last);
// Not addStyleTag: an export's policy refuses a <style>, and setting a style from script is fine.
await page.evaluate((id) => {
  document.querySelector<HTMLElement>(`#${id} ol`)!.style.display = "none";
}, section);
await page.screenshot({
  // The demo's last card is on the right, so its model sits left of centre.
  clip,
  path: path.join(assets, `${name}-poster.jpg`),
  type: "jpeg",
  quality: 80,
});
await browser.close();
server.close();
