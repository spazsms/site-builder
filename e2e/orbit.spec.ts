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

const STATIONS = 6;
const SHOTS = "e2e/screenshots";

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test("every station shows its card and a drawn model", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await waitForModel(page, "orbit");
  for (let index = 0; index < STATIONS; index++) {
    await showStation(page, "orbit", index);
    const active = page.locator("#orbit li[data-active=true]");
    await expect(active).toHaveCount(1);
    await expect(active.locator("h2")).toBeVisible();
    expect(await drawnPixels(page)).toBeGreaterThan(2000);
    // Saved for a person to look at (CI uploads them); not compared pixel by pixel.
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-station-${index + 1}.png` });
  }
  expect(errors).toEqual([]);
});

test("all scenes share one WebGL context", async ({ page }) => {
  await page.addInitScript(() => {
    const canvases = new Set<HTMLCanvasElement>();
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")!
      .value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string]) {
      const context = original.apply(this, args as never);
      if (context && args[0].startsWith("webgl")) canvases.add(this);
      return context;
    } as HTMLCanvasElement["getContext"];
    Object.assign(window, { glCanvases: canvases });
  });
  await page.goto("/");
  await waitForModel(page, "orbit");
  // The other scenes share the canvas: loading them must not open a second context.
  await waitForModel(page, "journey");
  await waitForModel(page, "reveal");
  const live = await page.evaluate(
    () =>
      [...(window as unknown as { glCanvases: Set<HTMLCanvasElement> }).glCanvases].filter(
        (canvas) => canvas.isConnected,
      ).length,
  );
  expect(live).toBe(1);
});

test("without WebGL the poster and every station stay readable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")!
      .value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string]) {
      return args[0].startsWith("webgl") ? null : original.apply(this, args as never);
    } as HTMLCanvasElement["getContext"];
  });
  await page.goto("/");
  const section = page.locator("#orbit");
  await expect(section.locator("img")).toHaveAttribute("src", POSTER);
  await expect(section.locator("h2")).toHaveCount(STATIONS);
  await expect(section.locator("h2").first()).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(section.locator("[data-active]")).toHaveCount(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the camera cuts to the nearest station and cards do not fade", async ({ page }) => {
    await page.goto("/");
    await waitForModel(page, "orbit");
    // Halfway between two stations, normal motion shows no card; here the nearest one shows.
    await scrollToStation(page, "orbit", 1.5);
    const active = page.locator("#orbit li[data-active=true]");
    await expect(active).toHaveCount(1);
    expect(await active.evaluate((card) => getComputedStyle(card).transitionDuration)).toBe("0s");
    expect(await drawnPixels(page)).toBeGreaterThan(2000);
  });
});

test("normal motion shows no card halfway between stations", async ({ page }) => {
  await page.goto("/");
  await waitForModel(page, "orbit");
  await scrollToStation(page, "orbit", 1.5);
  await expect(page.locator("#orbit li[data-active=true]")).toHaveCount(0);
});
