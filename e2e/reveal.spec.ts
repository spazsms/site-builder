import { expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  drawnPixels,
  POSTER,
  scrollToStation,
  showStation,
  waitForModel,
  watchErrors,
  test,
} from "./site.ts";

const SECTIONS = 3;
const SHOTS = "e2e/screenshots";

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test("every section shows its headline and a drawn object", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await waitForModel(page, "reveal");
  let settled = 0;
  for (let index = 0; index < SECTIONS; index++) {
    await showStation(page, "reveal", index);
    const active = page.locator("#reveal li[data-active=true]");
    await expect(active).toHaveCount(1);
    await expect(active.locator("h2")).toBeVisible();
    const drawn = await drawnPixels(page);
    expect(drawn).toBeGreaterThan(2000);
    settled = Math.max(settled, drawn);
    // Saved for a person to look at (CI uploads them); not compared pixel by pixel.
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-reveal-${index + 1}.png` });
  }
  // Halfway between two sections the object swells to cover the screen.
  await scrollToStation(page, "reveal", 0.5);
  await page.waitForTimeout(1500);
  expect(await drawnPixels(page)).toBeGreaterThan(settled);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-reveal-cover.png` });
  expect(errors).toEqual([]);
});

test("without WebGL the poster and every headline stay readable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")!
      .value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string]) {
      return args[0].startsWith("webgl") ? null : original.apply(this, args as never);
    } as HTMLCanvasElement["getContext"];
  });
  await page.goto("/");
  const section = page.locator("#reveal");
  await expect(section.locator("img")).toHaveAttribute("src", POSTER);
  await expect(section.locator("h2")).toHaveCount(SECTIONS);
  await expect(section.locator("h2").first()).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(section.locator("[data-active]")).toHaveCount(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the object cuts between sections and headlines do not fade", async ({ page }) => {
    await page.goto("/");
    await waitForModel(page, "reveal");
    await scrollToStation(page, "reveal", 1.4);
    const active = page.locator("#reveal li[data-active=true]");
    await expect(active).toHaveCount(1);
    expect(await active.evaluate((layer) => getComputedStyle(layer).transitionDuration)).toBe("0s");
    expect(await drawnPixels(page)).toBeGreaterThan(2000);
  });
});
