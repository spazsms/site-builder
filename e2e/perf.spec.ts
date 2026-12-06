import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const JS_BUDGET = 200 * 1024;
const LCP_BUDGET = 2500;
const CLS_BUDGET = 0.1;
const client = path.resolve(import.meta.dirname, "../apps/site/build/client");

test("the scripts the page loads first stay under 200 KB gzip", () => {
  test.skip(test.info().project.name !== "desktop", "the same files for every project");
  const html = readFileSync(path.join(client, "index.html"), "utf8");
  const scripts = new Set(html.match(/\/assets\/[^"]+\.js/g));
  expect(scripts.size).toBeGreaterThan(0);
  let total = 0;
  for (const script of scripts) total += gzipSync(readFileSync(path.join(client, script))).length;
  test.info().annotations.push({
    type: "initial JS",
    description: `${(total / 1024).toFixed(1)} KB gzip in ${scripts.size} files`,
  });
  expect(total).toBeLessThan(JS_BUDGET);
});

test("LCP and layout shift stay in budget on a mid-range phone", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "measured on the phone profile only");
  // Lighthouse's mobile profile: 4x slower CPU, 1.6 Mbps down, 150 ms round trip.
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await page.addInitScript(() => {
    const seen = { lcp: 0, cls: 0 };
    Object.assign(window, { vitals: seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) seen.lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[])
        if (!entry.hadRecentInput) seen.cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/", { waitUntil: "load" });
  // Let late paints and shifts land before reading.
  await page.waitForTimeout(3000);
  const { lcp, cls } = await page.evaluate(
    () => (window as unknown as { vitals: { lcp: number; cls: number } }).vitals,
  );
  info.annotations.push({
    type: "vitals",
    description: `LCP ${Math.round(lcp)} ms, CLS ${cls.toFixed(3)}`,
  });
  expect(lcp).toBeGreaterThan(0);
  expect(lcp).toBeLessThan(LCP_BUDGET);
  expect(cls).toBeLessThan(CLS_BUDGET);
});
