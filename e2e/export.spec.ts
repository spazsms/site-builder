import { expect } from "@playwright/test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { EXPORT_DIR } from "./serve.ts";
import { CSP_EXPECTED, test } from "./site.ts";
import { DRAFT_ASSET, DRAFT_TEXT, readTemplate } from "./templates.ts";

// Runs only on an export (`npm run e2e:export`); the other site specs check its viewpoints.
test.skip(!EXPORT_DIR, "needs E2E_SITE_DIR, set by npm run e2e:export");

// The template that was exported (the demo unless `E2E_TEMPLATE` says otherwise).
const demo = readTemplate(process.env.E2E_TEMPLATE ?? "demo");

test("the export has no studio preview", () => {
  test.skip(test.info().project.name !== "desktop", "the same files for every project");
  expect(existsSync(path.join(EXPORT_DIR!, "preview"))).toBe(false);
  // An export names each file after its asset id.
  for (const [id, asset] of Object.entries(demo.assets)) {
    const extension = path.extname(asset.url);
    expect(existsSync(path.join(EXPORT_DIR!, "assets", `${id}${extension}`)), id).toBe(true);
  }
});

test("a draft shape, its text and its file are nowhere in the export", () => {
  test.skip(test.info().project.name !== "desktop", "the same files for every project");
  const names = readdirSync(EXPORT_DIR!, { recursive: true, encoding: "utf8" });
  const files = names.filter((name) => statSync(path.join(EXPORT_DIR!, name)).isFile());
  expect(files.length).toBeGreaterThan(0);
  const leaks = files.filter((name) => {
    const text = `${name}\n${readFileSync(path.join(EXPORT_DIR!, name), "latin1")}`;
    return text.includes(DRAFT_TEXT) || text.includes(DRAFT_ASSET);
  });
  expect(leaks).toEqual([]);
});

for (const { path: pagePath } of demo.pages) {
  test(`${pagePath} loads every file from the export itself`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const elsewhere: string[] = [];
    const failed: string[] = [];
    page.on("request", (request) => {
      if (!request.url().startsWith(origin) && !request.url().startsWith("data:")) {
        elsewhere.push(request.url());
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(pagePath);
    // A page may have no sections (the demo's /specs), so check the document, not what it shows.
    await expect(page).toHaveTitle(/\S/);
    // Scroll through, so lazy scenes and their models load too.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    });
    await page.waitForLoadState("networkidle");
    expect(elsewhere).toEqual([]);
    expect(failed).toEqual([]);
  });
}

test("every page ships a strict policy in its headers and in a meta tag", async ({ request }) => {
  test.skip(test.info().project.name !== "desktop", "the same files for every project");
  expect(existsSync(path.join(EXPORT_DIR!, "_headers"))).toBe(true);
  expect(existsSync(path.join(EXPORT_DIR!, "headers.nginx.conf"))).toBe(true);
  for (const { path: pagePath } of demo.pages) {
    const response = await request.get(pagePath);
    const header = response.headers()["content-security-policy"] ?? "";
    expect(header, pagePath).toContain("default-src 'self'");
    expect(header, pagePath).toContain("frame-ancestors 'none'");
    expect(header, pagePath).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["cache-control"]).toBe("no-cache");
    expect(await response.text()).toMatch(/<meta http-equiv="Content-Security-Policy"/);
  }
  const [modelId, model] = Object.entries(demo.assets).find(([, asset]) => asset.kind === "model")!;
  const file = await request.get(`/assets/${modelId}${path.extname(model.url)}`);
  expect(file.headers()["cache-control"]).toContain("immutable");
});

test("an inline script that is not the page's own is blocked", async ({ page, csp }) => {
  test.info().annotations.push({ type: CSP_EXPECTED });
  await page.goto("/");
  await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.injected = true";
    document.body.append(script);
  });
  expect(await page.evaluate(() => "injected" in window)).toBe(false);
  await expect.poll(() => csp.length).toBeGreaterThan(0);
  expect(csp.every((violation) => violation.startsWith("script-src-elem inline"))).toBe(true);
});
