import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./site.ts";

// Runs on the canvas fixture's export (`npm run e2e:canvas`), once as drawn and once with every
// text twice as long.
test.skip(!process.env.E2E_CANVAS, "needs the canvas fixture, set by npm run e2e:canvas");
test.skip(({ isMobile }) => isMobile, "sets its own widths");

const WIDTHS = [1440, 1280, 744, 390, 320];
const NARROW = [744, 390, 320];
const twice = process.env.E2E_CANVAS === "twice";

interface Box {
  id: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
}

/** The boxes of the page's shapes and of the texts in them, in DOM order. */
const measure = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const box = (element: Element, id: string): Box => {
      const { x, y, right, bottom } = element.getBoundingClientRect();
      return { id, x, y: y + scrollY, right, bottom: bottom + scrollY };
    };
    return [...document.querySelectorAll(".cv-shape")].map((shape) => ({
      shape: box(
        shape,
        shape.getAttribute("data-type") + ":" + shape.querySelector("[data-type]")?.id,
      ),
      texts: [...shape.querySelectorAll(".cv-text")].map((text) =>
        box(text, text.textContent ?? ""),
      ),
      layout: getComputedStyle(shape).position,
    }));
  }) as Promise<{ shape: Box; texts: Box[]; layout: string }[]>;

for (const width of WIDTHS) {
  test(`draws at ${width} px${twice ? " with text twice as long" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator(".cv-shape").first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "horizontal scroll").toBeLessThanOrEqual(0);

    const shapes = await measure(page);
    expect(shapes.length).toBeGreaterThan(3);
    if (NARROW.includes(width)) {
      // One column in reading order: each shape starts below the one before, and none overlaps.
      for (const [index, { shape }] of shapes.entries()) {
        const next = shapes[index + 1]?.shape;
        if (next)
          expect(next.y, `${next.id} below ${shape.id}`).toBeGreaterThanOrEqual(shape.bottom - 0.5);
        expect(shape.x, shape.id).toBeGreaterThanOrEqual(0);
        expect(shape.right, shape.id).toBeLessThanOrEqual(width);
      }
      // Nothing is cut off: every text ends inside its shape.
      for (const { shape, texts } of shapes) {
        for (const text of texts) {
          expect(text.right, text.id).toBeLessThanOrEqual(shape.right + 0.5);
          expect(text.bottom, text.id).toBeLessThanOrEqual(shape.bottom + 0.5);
        }
      }
    } else {
      // The desktop layout: the first two shapes side by side, scaled to fit.
      expect(shapes.every(({ layout }) => layout === "absolute")).toBe(true);
      expect(shapes[1]!.shape.x).toBeGreaterThan(shapes[0]!.shape.right - 1);
      expect(shapes.at(-1)!.shape.right).toBeLessThanOrEqual(width);
    }
    await page.screenshot({
      path: `e2e/results/canvas/${twice ? "twice-" : ""}${width}.png`,
      fullPage: true,
    });
  });
}

// Moderate findings that still fail: contrast, and the structure a screen reader navigates by.
const MODERATE_RULES = ["color-contrast", "heading-order", "page-has-heading-one", "region"];

for (const width of [1280, 390]) {
  test(`has no accessibility violations at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).analyze();
    const failing = violations.filter(
      ({ id, impact }) =>
        impact === "serious" || impact === "critical" || MODERATE_RULES.includes(id),
    );
    expect(
      failing.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`),
    ).toEqual([]);
  });
}

test("the page has one h1 and loads only the fonts it uses", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  const preloads = await page
    .locator('link[rel="preload"][as="font"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  // The theme is Unbounded and Geist: nothing else is preloaded.
  expect(preloads.map((href) => /(unbounded|geist)/.test(href ?? ""))).toEqual([true, true]);
});
