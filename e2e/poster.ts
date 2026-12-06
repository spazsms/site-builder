import { chromium } from "@playwright/test";
import path from "node:path";
import { serve } from "./serve.ts";
import { showStation, waitForModel, WEBGL_ARGS } from "./site.ts";

// Screenshots the demo's last station into the model's poster. Run after `npm run build`.
const server = serve(3101);
const browser = await chromium.launch({ args: WEBGL_ARGS });
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await page.goto("http://127.0.0.1:3101/");
await waitForModel(page, "orbit");
await showStation(page, "orbit", 5);
await page.addStyleTag({ content: "#orbit ol { display: none }" });
await page.screenshot({
  // The last card is on the right, so the model sits left of centre.
  clip: { x: 170, y: 280, width: 440, height: 200 },
  path: path.resolve(import.meta.dirname, "../apps/site/public/assets/kestrel-poster.jpg"),
  type: "jpeg",
  quality: 80,
});
await browser.close();
server.close();
