import { expect, type Page } from "@playwright/test";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { EXPORT_DIR } from "./serve.ts";
import { test } from "./site.ts";

// The preview shows a live site and takes its document over the bridge: only the studio may frame it.
// Build output only (an export has no /preview).
test.skip(!!EXPORT_DIR, "an export has no preview");
test.skip(({ isMobile }) => isMobile, "the same headers for every project");

const STUDIO = "http://localhost:3001";
const frames = (page: Page) => page.frames().map((frame) => frame.url());

test("the studio's origin can frame the preview", async ({ page, baseURL }) => {
  const preview = `${new URL(baseURL!).origin}/preview`;
  // A page of the real studio (the dev server or the build, whichever the run started).
  await page.goto(STUDIO);
  await page.evaluate((src) => {
    const frame = document.createElement("iframe");
    frame.src = src;
    document.body.append(frame);
  }, preview);
  await expect.poll(() => frames(page)).toContain(preview);
  expect(frames(page)).not.toContain("chrome-error://chromewebdata/");
});

test("a page on another origin cannot", async ({ page, baseURL }) => {
  const preview = `${new URL(baseURL!).origin}/preview`;
  const other = createServer((_request, response) => {
    response.setHeader("content-type", "text/html");
    response.end(`<!doctype html><iframe src="${preview}"></iframe>`);
  }).listen(0, "127.0.0.1");
  await once(other, "listening");
  try {
    await page.goto(`http://127.0.0.1:${(other.address() as AddressInfo).port}/`);
    await expect.poll(() => frames(page)).toContain("chrome-error://chromewebdata/");
    expect(frames(page)).not.toContain(preview);
  } finally {
    other.close();
    other.closeAllConnections();
  }
});
