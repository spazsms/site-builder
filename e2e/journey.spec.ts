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

const MILESTONES = 4;
const SHOTS = "e2e/screenshots";

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test("every milestone shows its card and a drawn scene", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await waitForModel(page, "journey");
  for (let index = 0; index < MILESTONES; index++) {
    await showStation(page, "journey", index);
    const active = page.locator("#journey li[data-active=true]");
    await expect(active).toHaveCount(1);
    await expect(active.locator("h2")).toBeVisible();
    expect(await drawnPixels(page)).toBeGreaterThan(2000);
    // Saved for a person to look at (CI uploads them); not compared pixel by pixel.
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-milestone-${index + 1}.png` });
  }
  expect(errors).toEqual([]);
});

test("without WebGL the poster and every milestone stay readable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")!
      .value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string]) {
      return args[0].startsWith("webgl") ? null : original.apply(this, args as never);
    } as HTMLCanvasElement["getContext"];
  });
  await page.goto("/");
  const section = page.locator("#journey");
  await expect(section.locator("img")).toHaveAttribute("src", POSTER);
  await expect(section.locator("h2")).toHaveCount(MILESTONES);
  await expect(section.locator("h2").first()).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(section.locator("[data-active]")).toHaveCount(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the camera cuts to the nearest milestone and cards do not fade", async ({ page }) => {
    await page.goto("/");
    await waitForModel(page, "journey");
    // Between two milestones, normal motion shows no card; here the nearest one shows.
    await scrollToStation(page, "journey", 1.4);
    const active = page.locator("#journey li[data-active=true]");
    await expect(active).toHaveCount(1);
    expect(await active.evaluate((card) => getComputedStyle(card).transitionDuration)).toBe("0s");
    expect(await drawnPixels(page)).toBeGreaterThan(2000);
  });
});

test("normal motion shows no card halfway between milestones", async ({ page }) => {
  await page.goto("/");
  await waitForModel(page, "journey");
  await scrollToStation(page, "journey", 1.5);
  await expect(page.locator("#journey li[data-active=true]")).toHaveCount(0);
});
