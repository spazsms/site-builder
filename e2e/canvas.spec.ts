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

test.describe("GIF, video and PDF", () => {
  test("a video has controls, plays from the site's own files and starts silent", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const video = page.locator("video.cv-video");
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveAttribute("controls", "");
    // It does not start by itself.
    await page.waitForTimeout(500);
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
    await video.evaluate((element: HTMLVideoElement) => element.play());
    await expect
      .poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime))
      .toBeGreaterThan(0.1);
    // Any policy violation (media-src) fails the test through the `csp` fixture.
  });

  test("a PDF is served as a PDF that may not be sniffed, and its card links to it", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    const link = page.getByRole("link", { name: /Mote spec sheet/ });
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener");
    const response = await request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/pdf");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  test("a GIF plays, and a button stops it on its first frame", async ({ page }) => {
    await page.goto("/");
    const gif = page.locator(".cv-gif");
    await gif.scrollIntoViewIfNeeded();
    await expect(gif.locator("img")).toBeVisible();
    await gif.getByRole("button", { name: "Pause animation" }).click();
    await expect(gif.getByRole("img", { name: /sliding/ })).toHaveJSProperty("tagName", "CANVAS");
    await expect(gif.locator("img")).toHaveCount(0);
    await gif.getByRole("button", { name: "Play animation" }).click();
    await expect(gif.locator("img")).toBeVisible();
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("a GIF stops on its first frame by itself", async ({ page }) => {
      await page.goto("/");
      const gif = page.locator(".cv-gif");
      await gif.scrollIntoViewIfNeeded();
      await expect(gif.getByRole("img", { name: /sliding/ })).toHaveJSProperty("tagName", "CANVAS");
      await expect(gif.getByRole("button", { name: "Play animation" })).toBeVisible();
      // The canvas holds a picture: the first frame has a dark background and a border.
      const drawn = await gif.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        return data.some((value) => value > 0);
      });
      expect(drawn).toBe(true);
    });
  });
});

test.describe("gallery and card stack", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const gallery = (page: import("@playwright/test").Page) =>
    page.getByRole("region", { name: "Gallery, scrolls sideways" });
  const cards = (page: import("@playwright/test").Page) =>
    page.getByRole("region", { name: "Cards that stack as you scroll" });

  test("every panel and card can be reached with the keyboard", async ({ page }) => {
    await page.goto("/");
    await gallery(page).focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { name: "Beach" })).toBeInViewport({ ratio: 1 });

    await cards(page).focus();
    await page.keyboard.press("End");
    await expect(page.getByRole("heading", { name: "Pair it" })).toBeInViewport({ ratio: 1 });
  });

  test("the gallery scrolls with the wheel and with a drag", async ({ page }) => {
    await page.goto("/");
    await gallery(page).scrollIntoViewIfNeeded();
    const left = () => gallery(page).evaluate((element) => element.scrollLeft);
    const box = (await gallery(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 200);
    await expect.poll(left).toBeGreaterThan(0);

    const from = await left();
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 200, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(left).toBeGreaterThan(from);
  });

  test("with reduced motion both are plain lists, and all text shows", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    for (const region of [gallery(page), cards(page)]) {
      const hidden = await region.evaluate(
        (element) => element.scrollHeight - element.clientHeight,
      );
      expect(hidden).toBeLessThanOrEqual(1);
      const stuck = await region
        .locator(".cv-panel")
        .evaluateAll((panels) => panels.filter((p) => getComputedStyle(p).position === "sticky"));
      expect(stuck).toHaveLength(0);
    }
  });
});
