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

/** The boxes of the page's pinned shapes and of the texts in them, in DOM order. */
const measure = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const box = (element: Element, id: string): Box => {
      const { x, y, right, bottom } = element.getBoundingClientRect();
      return { id, x, y: y + scrollY, right, bottom: bottom + scrollY };
    };
    return [...document.querySelectorAll(".cv-shape:not([data-float])")]
      .filter((shape) => !shape.closest("dialog"))
      .map((shape) => ({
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

for (const width of [1280, 390]) {
  test.describe(`at ${width} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
    });

    test("a floating shape keeps its place after a 2000 px scroll", async ({ page }) => {
      const float = page.locator(".cv-shape[data-float]");
      await expect(float).toBeVisible();
      const before = await float.boundingBox();
      // The phone's one column is shorter than the page drawn at 2000 px, so it scrolls to its end.
      await page.evaluate(() => window.scrollTo(0, 2000));
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(
        width < 600 ? 500 : 2000,
      );
      const after = await float.boundingBox();
      expect(after).toEqual(before);
      // It stays on the screen, and on the phone it takes no more than 46% of the width.
      expect(after!.x).toBeGreaterThanOrEqual(0);
      expect(after!.x + after!.width).toBeLessThanOrEqual(width);
      if (width < 600) expect(after!.width).toBeLessThanOrEqual(width * 0.46 + 0.5);
    });

    test("a modal opens from a button, traps focus and returns it", async ({ page }) => {
      const dialog = page.getByRole("dialog", { name: "Pre-order" });
      const opener = page.getByRole("button", { name: "Pre-order Mote" });
      const close = async (how: () => Promise<void>) => {
        await opener.focus();
        await opener.press("Enter");
        await expect(dialog).toBeVisible();
        await how();
        await expect(dialog).toBeHidden();
        await expect(opener).toBeFocused();
      };

      await close(() => page.keyboard.press("Escape"));
      await close(() => dialog.getByRole("button", { name: "Close", exact: true }).click());
      await close(() => dialog.getByRole("button", { name: "Not now" }).click());
      // A click on the backdrop: the corner of the screen is outside the dialog.
      await close(() => page.mouse.click(4, 4));

      // The page behind is inert: Tab cycles through the dialog and then leaves the page (to the
      // browser's own controls), and never lands on the page behind it.
      await opener.press("Enter");
      await expect(dialog).toBeVisible();
      const reached = new Set<string>();
      for (let press = 0; press < 6; press++) {
        await page.keyboard.press("Tab");
        reached.add(
          await page.evaluate(() => {
            const active = document.activeElement;
            if (!active || active === document.body) return "browser";
            return active.closest("dialog") ? "dialog" : "page";
          }),
        );
      }
      expect(reached.has("page")).toBe(false);
      expect(reached.has("dialog")).toBe(true);
      await page.keyboard.press("Escape");

      // It fits the screen, and a modal wider than the screen is in the narrow layout.
      await opener.press("Enter");
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // On the desktop layout a line that was drawn not to wrap runs on, as it was drawn: only the
      // narrow layout promises that nothing is wider than the dialog.
      if (width < 480 + 32 || !twice) {
        const overflow = await dialog.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }
      if (width < 480 + 32) {
        const shape = (await dialog.locator(".cv-shape").boundingBox())!;
        expect(shape.width).toBeLessThanOrEqual(box.width);
      }
      await expect(dialog.getByText("Pre-orders open soon")).toBeVisible();
      await page.screenshot({
        path: `e2e/results/canvas/${twice ? "twice-" : ""}modal-${width}.png`,
      });
    });
  });
}
