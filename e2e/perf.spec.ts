import { expect } from "@playwright/test";
import { test } from "./site.ts";

const LCP_BUDGET = 2500;
const CLS_BUDGET = 0.1;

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

test("the theme's fonts load from the site itself, with the fallback standing in until then", async ({
  page,
}) => {
  const requested: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font") requested.push(new URL(request.url()).origin);
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family),
  );
  expect(loaded.map((name) => name.replaceAll('"', "")).sort()).toEqual(["Inter", "Manrope"]);
  expect(new Set(requested)).toEqual(new Set([new URL(page.url()).origin]));
  // The metric-matched stand-ins are declared too: the stack names them after the real font.
  const stack = await page.evaluate(() =>
    getComputedStyle(document.querySelector("h1")!).fontFamily.replaceAll('"', ""),
  );
  expect(stack).toBe("Manrope, Manrope Fallback, system-ui, sans-serif");
});
