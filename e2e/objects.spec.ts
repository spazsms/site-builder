import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./site.ts";

// Runs on the objects fixture's export (`npm run e2e:canvas`).
test.skip(process.env.E2E_CANVAS !== "objects", "needs the objects fixture");
test.skip(({ isMobile }) => isMobile, "sets its own size");
test.use({ viewport: { width: 1280, height: 800 } });

test("four canvases run at most, and the others show their picture", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cv-object canvas")).toHaveCount(4);
  await page.waitForTimeout(500);
  await expect(page.locator(".cv-object canvas")).toHaveCount(4);
  // The ones that wait show their still picture.
  await expect(page.locator(".cv-object:not([data-live]) img")).not.toHaveCount(0);
  await page.screenshot({ path: "e2e/results/canvas/objects.png" });
});

test("text over an object is on top of it", async ({ page }) => {
  await page.goto("/");
  const text = page.getByText("Text over the object");
  await expect(page.locator("#i-model-1 canvas, [id$=model-1] canvas")).toHaveCount(1);
  const onTop = await text.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(onTop).toBe(true);
});

test("turns by the arrow keys, a drag and the slider", async ({ page }) => {
  await page.goto("/");
  const object = page.getByRole("slider", { name: "Turn Speaker 1" });
  await expect(object.locator("canvas")).toBeVisible();
  await object.focus();
  await page.keyboard.press("ArrowRight");
  await expect(object).toHaveAttribute("aria-valuenow", "15");

  const box = (await object.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 40 + box.width / 2, box.y + 30);
  await page.mouse.up();
  await expect(object).toHaveAttribute("aria-valuenow", "195");

  await page.getByRole("slider", { name: "Turn the speaker" }).fill("90");
  await expect(object).toHaveAttribute("aria-valuenow", "90");
});

test("draws in a floating shape and in a modal, which goes ahead of the page", async ({ page }) => {
  await page.goto("/");
  // While six are on screen the floating one waits; once they are gone it takes a free canvas.
  await expect(page.locator("[data-float] canvas")).toHaveCount(0);
  await page.mouse.wheel(0, 1500);
  await expect(page.locator("[data-float] canvas")).toHaveCount(1);
  await page.locator("[data-target=viewer]").click();
  await expect(page.locator("dialog[open] canvas")).toHaveCount(1);
  expect(await page.locator(".cv-object canvas").count()).toBeLessThanOrEqual(4);
  await page.screenshot({ path: "e2e/results/canvas/objects-modal.png" });
});

for (const [name, use] of [
  ["with reduced motion", { reducedMotion: "reduce" as const }],
  ["without WebGL", { launch: true }],
] as const) {
  test(`shows the still pictures ${name}`, async ({ page }) => {
    if ("reducedMotion" in use) await page.emulateMedia(use);
    else
      await page.addInitScript(() => {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own canvas below
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          kind: string,
          ...rest: unknown[]
        ) {
          return kind.startsWith("webgl") ? null : real.call(this, kind, ...(rest as []));
        } as typeof real;
      });
    const scripts: string[] = [];
    page.on("request", (request) => scripts.push(request.url()));
    await page.goto("/");
    await expect(page.getByRole("img", { name: "Speaker 1" })).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.locator(".cv-object canvas")).toHaveCount(0);
    await expect(page.getByRole("slider", { name: "Turn the speaker" })).toHaveCount(0);
    expect(scripts.filter((url) => url.endsWith(".glb"))).toEqual([]);
  });
}

test("a slider pulls the parts apart, and a swatch colours the object and its shape", async ({
  page,
}) => {
  await page.goto("/");
  await page.mouse.wheel(0, 900);
  const pull = page.getByRole("slider", { name: "Pull the parts apart" });
  await expect(pull).toHaveValue("70");
  const apart = page.getByRole("slider", { name: "Turn Taken apart" });
  await expect(apart.locator("img")).toHaveCount(0);
  const spread = await apart.screenshot();
  await pull.fill("0");
  await expect.poll(async () => (await apart.screenshot()).equals(spread)).toBe(false);

  const shape = page.locator(".cv-shape", { has: page.getByRole("radio", { name: "Ember" }) });
  const object = page.getByRole("slider", { name: "Turn Coloured speaker" });
  await expect(object.locator("img")).toHaveCount(0);
  const fill = () => shape.evaluate((element) => getComputedStyle(element).backgroundColor);
  const [ember, drawn] = [await fill(), await object.screenshot()];
  await expect(page.getByRole("radio", { name: "Ember" })).toBeChecked();
  await page.getByRole("radio", { name: "Ember" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Forest" })).toBeChecked();
  expect(await fill()).not.toBe(ember);
  await expect.poll(async () => (await object.screenshot()).equals(drawn)).toBe(false);
  await page.screenshot({ path: "e2e/results/canvas/objects-parts.png" });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
