import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { test } from "./site.ts";
import { canvasDraft, readDraft, resetDraft, saveBadge } from "./studio.ts";

type Saved = { pages: { canvas: { shapes: Record<string, unknown>[] } }[] };
const shapesOf = async (request: Parameters<typeof readDraft>[0]) =>
  ((await readDraft(request)) as Saved).pages[0]!.canvas.shapes;

const box = (id: string, x: number, y: number, w = 96, h = 96) => ({
  id,
  type: "rect",
  name: id,
  x,
  y,
  w,
  h,
  pinned: true,
  fill: null,
  points: [],
  items: [],
});

const saved = (page: Page) =>
  expect(saveBadge(page)).toHaveText("Draft saved", { timeout: 15_000 });
const ground = (page: Page) => page.getByRole("main", { name: "Workspace" });
// The page is fitted at 80% in a 1440 px window: page (x, y) is on the screen at (456 + 0.8x, 112 + 0.8y).
const at = (x: number, y: number) => ({ x: 456 + 0.8 * x, y: 112 + 0.8 * y });

test.beforeEach(async ({ request }) => {
  await resetDraft(request, canvasDraft());
});

test("draws, moves and undoes a shape with the mouse", async ({ page, request }) => {
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  await page.getByRole("button", { name: "Rectangle" }).click();
  // A drag of 40 px is a click: the default size, 360 by 216, with its top left on the grid.
  const from = at(480, 240);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 32, from.y, { steps: 4 });
  await page.mouse.up();
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await expect(
    list.getByRole("button", { name: "Rectangle", exact: true, pressed: true }),
  ).toBeVisible();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ type: "rect", x: 480, y: 240, w: 360, h: 216 }]);

  // One drag is one step of undo.
  const inside = at(600, 330);
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.down();
  await page.mouse.move(inside.x + 96, inside.y + 48, { steps: 8 });
  await page.mouse.up();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ x: 600, y: 312 }]);
  await page.getByRole("button", { name: "Undo" }).click();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ x: 480, y: 240 }]);
});

test("draws, moves, resizes and deletes a shape with the keyboard alone", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  // Enter on a tool places its default size in the middle of the view.
  await page.getByRole("button", { name: "Rectangle" }).focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await expect(
    list.getByRole("button", { name: "Rectangle", exact: true, pressed: true }),
  ).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ x: 192, y: 336, w: 384, h: 240 }]);
  await page.keyboard.press("Delete");
  await saved(page);
  expect(await shapesOf(request)).toEqual([]);
  // Escape lets go of a selection.
  await page.getByRole("button", { name: "Rectangle" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("toolbar", { name: /shape tools/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: /shape tools/ })).toHaveCount(0);
});

test("picks a shape from the list and reorders it with the keyboard", async ({ page, request }) => {
  await resetDraft(request, canvasDraft([box("one", 96, 96), box("two", 288, 96)]));
  await page.goto("/");
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "one", exact: true }).click();
  await page.keyboard.press("ArrowRight");
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([
    { id: "one", x: 120 },
    { id: "two", x: 288 },
  ]);
  // Space picks up, arrows move, Space drops. How many presses it takes depends on when dnd-kit
  // measured the rows, so press until its own announcement says where the shape is.
  await page.getByRole("button", { name: "Reorder one" }).focus();
  await page.keyboard.press("Space");
  const announced = page.locator('[id^="DndLiveRegion"]');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    if ((await announced.textContent()) === "one is over position 2 of 2.") break;
  }
  await expect(announced).toHaveText("one is over position 2 of 2.");
  await page.keyboard.press("Space");
  await saved(page);
  expect((await shapesOf(request)).map((shape) => shape.id)).toEqual(["two", "one"]);
});

test("drags one of a hundred shapes at 50 frames a second", async ({ page, request }) => {
  // 8 columns of 96 px shapes 24 px apart fill the page's 960 px.
  const crowd = Array.from({ length: 100 }, (_, i) =>
    box(`s${i}`, (i % 8) * 120, Math.floor(i / 8) * 120),
  );
  await resetDraft(request, canvasDraft(crowd));
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Pages and shapes" }).getByRole("listitem"),
  ).toHaveCount(101);
  const start = at(48, 48);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // Frames are counted across the moves only: the press and the release each draw the selection or
  // the document once, which is a step, not a drag.
  const MOVES = 120;
  const count = (action: "start" | "stop") =>
    page.evaluate((what) => {
      const w = window as unknown as { counter?: { frames: number; start: number; stop: boolean } };
      if (what === "start") {
        const counter = { frames: 0, start: performance.now(), stop: false };
        w.counter = counter;
        const tick = () => {
          counter.frames++;
          if (!counter.stop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return 0;
      }
      w.counter!.stop = true;
      return (w.counter!.frames / (performance.now() - w.counter!.start)) * 1000;
    }, action);
  let rate = 0;
  for (let i = 1; i <= MOVES; i++) {
    if (i === 6) await count("start");
    if (i === MOVES - 5) rate = await count("stop");
    await page.mouse.move(start.x + i * 4, start.y + i * 2);
    // Frame pacing: one pointer move a frame, as a mouse sends them.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
  await page.mouse.up();
  console.log(`drag with 100 shapes: ${rate.toFixed(1)} frames a second`);
  // CI machines are shared and software-rendered: the number is for the development machine.
  if (!process.env.CI) expect(rate).toBeGreaterThanOrEqual(50);
  await saved(page);
  expect((await shapesOf(request))[0]).toMatchObject({ id: "s0" });
});

for (const theme of ["light", "dark"]) {
  test(`has no accessibility violations with a shape selected, in the ${theme} studio`, async ({
    page,
    request,
  }) => {
    await resetDraft(request, canvasDraft([box("one", 96, 96, 360, 216), box("two", 528, 96)]));
    await page.goto("/");
    if (theme === "dark") await page.getByRole("button", { name: "Use dark studio" }).click();
    await page
      .getByRole("navigation", { name: "Pages and shapes" })
      .getByRole("button", { name: "one", exact: true })
      .click();
    await expect(page.getByRole("toolbar", { name: /shape tools/ })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
    ).toEqual([]);
  });
}
