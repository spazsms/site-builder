import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { serve } from "./serve.ts";
import { waitForModel, WEBGL_ARGS } from "./site.ts";

// Renders each block's demo section from the built site into `packages/blocks/<name>/thumbnail.webp`,
// for the studio's "Add section" picker. Run after `npm run build`: `npm run thumbnails`.
// Reduced motion keeps it repeatable: nothing animates. The 3D scenes use software WebGL and are
// photographed once their model has loaded, parked at the first viewpoint.
const WIDTH = 1280;
const MAX_HEIGHT = 720;
const THUMB_WIDTH = 480;
const blocksDir = path.resolve(import.meta.dirname, "../packages/blocks");

type Doc = {
  pages: { path: string; sections: { id: string; type: string }[] }[];
};
const demo = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, "../templates/demo.json"), "utf8"),
) as Doc;
const blockTypes = [
  ...(await readFile(path.join(blocksDir, "index.ts"), "utf8")).matchAll(
    /type: "([a-z]+(?:\.[a-z-]+)+)"/g,
  ),
].map((match) => match[1]!);

const server = serve(3102);
const browser = await chromium.launch({ args: WEBGL_ARGS });
const context = await browser.newContext({
  viewport: { width: WIDTH, height: 800 },
  reducedMotion: "reduce",
});
const page = await context.newPage();
const encoder = await context.newPage();

for (const type of blockTypes) {
  const found = demo.pages.flatMap((owner) =>
    owner.sections.filter((s) => s.type === type).map((s) => ({ owner, id: s.id })),
  )[0];
  if (!found) throw new Error(`The demo has no ${type} section to photograph`);
  await page.goto(`http://127.0.0.1:3102${found.owner.path}`);
  const section = page.locator(`[data-section-id="${found.id}"]`);
  await section.scrollIntoViewIfNeeded();
  if (type === "scene.orbit" || type === "scene.journey") {
    await waitForModel(page, found.id);
    // The camera settles and the card fades in within this.
    await page.waitForTimeout(1500);
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const box = (await section.boundingBox())!;
  const height = Math.min(box.height, MAX_HEIGHT);
  // The scenes draw on one fixed canvas that a full-page capture leaves out, so they are shot
  // from the viewport with the section's top at the top of it. The rest are cut from the page.
  const scene = type === "scene.orbit" || type === "scene.journey";
  if (scene) await page.evaluate((top) => window.scrollTo(0, window.scrollY + top), box.y);
  const png = await page.screenshot(
    scene
      ? { clip: { x: 0, y: 0, width: WIDTH, height } }
      : {
          fullPage: true,
          clip: {
            x: 0,
            y: box.y + (await page.evaluate(() => window.scrollY)),
            width: WIDTH,
            height,
          },
        },
  );
  // Chromium has no WebP screenshot, but its canvas encodes WebP, so no image library is needed.
  const webp = await encoder.evaluate(
    async ({ base64, width }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.round((image.height * width) / image.width);
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", 0.8).split(",")[1]!;
    },
    { base64: png.toString("base64"), width: THUMB_WIDTH },
  );
  const file = path.join(blocksDir, type.replace(".", "-"), "thumbnail.webp");
  await writeFile(file, Buffer.from(webp, "base64"));
  process.stdout.write(`${type} -> ${path.relative(process.cwd(), file)}\n`);
}

await browser.close();
server.close();
