import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene } from "three";
import { USDZExporter } from "three/addons/exporters/USDZExporter.js";
import { test } from "./site.ts";
import { canvasDraft, readDraft, resetDraft, SHOTS, saveBadge } from "./studio.ts";
import { ON_SUPABASE } from "./supabase.ts";

type Saved = {
  pages: { canvas: { shapes: Record<string, unknown>[] } }[];
  assets: Record<string, { kind: string; url: string }>;
};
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

/** A picture slot: an image item with no file yet. */
const slot = {
  id: "slot",
  type: "image",
  x: 24,
  y: 24,
  w: 240,
  h: 160,
  assetId: null,
  alt: "",
  action: { type: "none" },
};
const words = (text: string) => ({
  id: "words",
  type: "text",
  x: 24,
  y: 24,
  w: 312,
  h: 72,
  role: "title",
  text,
  font: null,
  size: 32,
  color: null,
  align: "left",
  wrap: true,
  action: { type: "none" },
});
const withItems = (id: string, x: number, y: number, items: object[]) => ({
  ...box(id, x, y, 360, 216),
  items,
});
const itemsOf = (shapes: Record<string, unknown>[], id: string) =>
  (shapes.find((shape) => shape.id === id) as { items: Record<string, unknown>[] }).items;

const UPLOADS = path.resolve(import.meta.dirname, "../apps/site/public/uploads");
// A 1 by 1 PNG.
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

/** Waits for the autosave to carry the words of the one text on the page. */
const textSaved = (request: Parameters<typeof readDraft>[0], text: string) =>
  expect
    .poll(async () => itemsOf(await shapesOf(request), "one")[0]?.text, { timeout: 15_000 })
    .toBe(text);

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

test("adds an item from the shape's bar and drags it into another shape, as one undo step", async ({
  page,
  request,
}) => {
  await resetDraft(
    request,
    canvasDraft([withItems("one", 96, 96, []), withItems("two", 528, 96, [])]),
  );
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "one", exact: true }).click();
  await page
    .getByRole("toolbar", { name: "one, shape tools" })
    .getByRole("button", { name: "Button" })
    .click();
  await expect(page.getByRole("toolbar", { name: "Button, item tools" })).toBeVisible();
  await saved(page);
  const [added] = itemsOf(await shapesOf(request), "one") as {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }[];
  expect(added).toMatchObject({ type: "button", label: "Button" });

  // The button is at the middle of "one"; carry it over "two": "Drop in two" shows on the way.
  const middle = at(96 + added!.x + added!.w / 2, 96 + added!.y + added!.h / 2);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(at(700, 200).x, at(700, 200).y, { steps: 10 });
  await expect(page.getByText("Drop in two")).toBeVisible();
  await page.mouse.up();
  await saved(page);
  const after = await shapesOf(request);
  expect(itemsOf(after, "one")).toEqual([]);
  expect(itemsOf(after, "two")).toMatchObject([{ id: added!.id, type: "button" }]);

  await page.getByRole("button", { name: "Undo" }).click();
  await saved(page);
  const undone = await shapesOf(request);
  expect(itemsOf(undone, "one")).toMatchObject([{ id: added!.id }]);
  expect(itemsOf(undone, "two")).toEqual([]);
});

test("drops an image file on a slot, then undoes it", async ({ page, request }) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [slot])]));
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  await page
    .getByRole("navigation", { name: "Pages and shapes" })
    .getByRole("button", { name: "one", exact: true })
    .click();
  const place = at(96 + 24 + 120, 96 + 24 + 80);
  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "dot.png", { type: "image/png" }));
    return transfer;
  }, PNG);
  let uploaded: string | null = null;
  try {
    await ground(page).dispatchEvent("drop", { dataTransfer, clientX: place.x, clientY: place.y });
    await expect(page.getByRole("toolbar", { name: "Image, item tools" })).toBeVisible();
    await saved(page);
    const draft = (await readDraft(request)) as Saved;
    const item = itemsOf(draft.pages[0]!.canvas.shapes, "one")[0]!;
    expect(item.assetId).toEqual(expect.any(String));
    const asset = draft.assets[item.assetId as string]!;
    expect(asset).toMatchObject({ kind: "image" });
    uploaded = asset.url;

    await page.getByRole("button", { name: "Undo" }).click();
    await saved(page);
    const undone = (await readDraft(request)) as Saved;
    expect(itemsOf(undone.pages[0]!.canvas.shapes, "one")[0]!.assetId).toBeNull();
    expect(Object.values(undone.assets).some((each) => each.url === uploaded)).toBe(false);
  } finally {
    // The upload is a real file in the site's public folder.
    if (uploaded?.startsWith("/uploads/"))
      rmSync(path.join(UPLOADS, path.basename(uploaded)), { force: true });
  }
});

test("edits a text where it stands, with the keyboard, as one undo step", async ({
  page,
  request,
}) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [words("Small enough")])]));
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "one", exact: true }).click();
  // The text is in the list under its shape: the first press picks it, the next one edits it.
  await list.getByRole("button", { name: "Small enough" }).click();
  await list.getByRole("button", { name: "Small enough" }).click();
  const box = page.getByRole("textbox", { name: "Text" });
  await expect(box).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Loud enough to find");
  // Nothing is saved while typing: the words go in once, when editing ends.
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await textSaved(request, "Loud enough to find");
  await page.getByRole("button", { name: "Undo" }).click();
  await textSaved(request, "Small enough");
});

test("edits a text with a double click, and warns when it is hard to read", async ({
  page,
  request,
}) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [words("Hello")])]));
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  const place = at(96 + 24 + 60, 96 + 24 + 30);
  await page.mouse.click(place.x, place.y);
  await page.mouse.dblclick(place.x, place.y);
  const box = page.getByRole("textbox", { name: "Text" });
  await expect(box).toBeFocused();
  await page.keyboard.type(" there");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);

  const bar = page.getByRole("toolbar", { name: /item tools/ });
  await bar.getByLabel("Font colour").fill("#c6cedb");
  await expect(page.getByText("Low contrast: 1.6:1.", { exact: false })).toBeVisible();
  await bar.getByLabel("Font colour").fill("#10131c");
  await expect(page.getByText(/Low contrast/)).toHaveCount(0);
  await bar.getByRole("button", { name: "Align centre" }).click();
  await bar.getByLabel("Font size in pixels").fill("40");
  await bar.getByLabel("Font size in pixels").press("Enter");
  await expect
    .poll(async () => itemsOf(await shapesOf(request), "one")[0], { timeout: 15_000 })
    .toMatchObject({ text: "Hello there", align: "center", size: 40, color: "#10131c" });
});

test("fills a shape from the Background popover", async ({ page, request }) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [words("Hello")])]));
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Pages and shapes" })
    .getByRole("button", { name: "one", exact: true })
    .click();
  await page.getByRole("button", { name: "Fill" }).click();
  const popover = page.getByRole("group", { name: "Background" });
  await popover.getByRole("button", { name: "Background #C9D2FF" }).click();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ fill: "#c9d2ff" }]);
  await popover.getByRole("button", { name: "Transparent" }).click();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ fill: null }]);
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

test("has no accessibility violations with an item selected and its alt text open", async ({
  page,
  request,
}) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [slot])]));
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Pages and shapes" })
    .getByRole("button", { name: "one", exact: true })
    .click();
  const place = at(96 + 24 + 120, 96 + 24 + 80);
  await page.mouse.click(place.x, place.y);
  await page.getByRole("button", { name: "Alt text" }).click();
  await expect(page.getByLabel("Text alternative")).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
});

test("has no accessibility violations while a text is edited and flagged", async ({
  page,
  request,
}) => {
  await resetDraft(request, canvasDraft([withItems("one", 96, 96, [words("Hello")])]));
  await page.goto("/");
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "one", exact: true }).click();
  await list.getByRole("button", { name: "Hello" }).click();
  await page
    .getByRole("toolbar", { name: /item tools/ })
    .getByLabel("Font colour")
    .fill("#c6cedb");
  await list.getByRole("button", { name: "Hello" }).click();
  await expect(page.getByRole("textbox", { name: "Text" })).toBeFocused();
  await expect(page.getByText(/Low contrast/)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    // The warning is about the site's text, which the studio shows but does not own.
    .exclude("[data-testid='page']")
    .exclude("textarea[aria-label='Text']")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
});

test("adds a modal, connects a button to it, and takes it back with one undo", async ({
  page,
  request,
}) => {
  const order = {
    id: "order",
    type: "button",
    x: 24,
    y: 24,
    w: 192,
    h: 46,
    label: "Pre-order Mote",
    look: "filled",
    size: "m",
    bg: null,
    fg: null,
    radius: 16,
    action: { type: "none" },
  };
  await resetDraft(request, canvasDraft([withItems("hero", 96, 96, [order])]));
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });

  // "What kind of page is this?": a modal, the Form size, a name.
  await page.getByRole("button", { name: "Add a page or modal" }).click();
  const kind = page.getByRole("dialog", { name: "What kind of page is this?" });
  await kind.getByRole("button", { name: /^Modal/ }).click();
  await kind.getByRole("button", { name: /^Form/ }).click();
  await kind.getByLabel("Name").fill("Pre-order");
  await page.screenshot({ path: `${SHOTS}/step-12-new-page.png` });
  await kind.getByRole("button", { name: "Create modal" }).click();
  await expect(page.getByText("Nothing opens this modal yet")).toBeVisible();
  await saved(page);
  const modal = async () =>
    (
      (await readDraft(request)) as {
        modals: { id: string; name: string; frame: { w: number; h: number } }[];
      }
    ).modals;
  expect(await modal()).toMatchObject([{ name: "Pre-order", frame: { w: 480, h: 528 } }]);
  await page.screenshot({ path: `${SHOTS}/step-12-modal.png` });

  // Back on the page: the button's Action panel connects it.
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "Home" }).first().click();
  await list.getByRole("button", { name: "hero", exact: true }).click();
  await list.getByRole("button", { name: "Pre-order Mote" }).click();
  await page
    .getByRole("toolbar", { name: /item tools/ })
    .getByRole("button", { name: "Action" })
    .click();
  await page.getByLabel("When clicked").selectOption("modal");
  await expect(page.getByText("No modal connected yet")).toBeVisible();
  await page.getByRole("button", { name: "Connect a modal" }).click();
  const connect = page.getByRole("dialog", { name: "Connect a modal" });
  await expect(connect.getByText("Which modal should “Pre-order Mote” open?")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/step-12-connect.png` });
  await connect.getByRole("button", { name: /Pre-order/ }).click();
  await saved(page);
  const action = async () => itemsOf(await shapesOf(request), "hero")[0]!.action;
  expect(await action()).toEqual({ type: "modal", modalId: (await modal())[0]!.id });

  // Delete the modal from its settings: the button no longer leads to it.
  await page
    .getByRole("toolbar", { name: /item tools/ })
    .getByRole("button", { name: "Action" })
    .click();
  await page.getByRole("button", { name: "Edit modal" }).click();
  await list.getByRole("button", { name: "Pre-order", exact: false }).first().click();
  await page.getByRole("button", { name: "Modal settings" }).click();
  await page.getByRole("button", { name: "Delete modal" }).click();
  await saved(page);
  expect(await modal()).toEqual([]);
  expect(await action()).toEqual({ type: "none" });
  // One undo brings back the modal and the button's connection.
  await page.getByRole("button", { name: "Undo" }).click();
  await saved(page);
  expect(await modal()).toHaveLength(1);
  expect(await action()).toEqual({ type: "modal", modalId: (await modal())[0]!.id });
});

test("places a size template where it is clicked, and changes a shape's size from its bar", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });
  await page.getByRole("button", { name: "Rectangle" }).click();
  const strip = page.getByRole("group", { name: "Size template, optional" });
  await strip.getByRole("button", { name: /Square/ }).click();
  const target = at(480, 600);
  await page.mouse.move(target.x, target.y);
  await expect(page.getByText("288 by 288").last()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/step-13-sizes.png` });
  await page.mouse.down();
  await page.mouse.up();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ type: "rect", x: 336, y: 456, w: 288, h: 288 }]);

  // The shape's own bar: Size, then Banner.
  await page
    .getByRole("toolbar", { name: /shape tools/ })
    .getByRole("button", { name: "Size" })
    .click();
  await expect(page.getByText("Now 288 by 288")).toBeVisible();
  await page.getByRole("button", { name: /Banner/ }).click();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ x: 24, y: 456, w: 912, h: 144 }]);
});

test("drops a model on the page: it draws at its own size, with a still picture, in one step", async ({
  page,
  request,
}) => {
  const model = readFileSync(
    path.resolve(import.meta.dirname, "../apps/site/public/assets/kestrel.glb"),
    "base64",
  );
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  const place = at(480, 300);
  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "drone.glb", { type: "model/gltf-binary" }));
    return transfer;
  }, model);
  const uploaded: string[] = [];
  try {
    await ground(page).dispatchEvent("drop", { dataTransfer, clientX: place.x, clientY: place.y });
    const canvas = page.getByTestId("page").locator(".cv-object canvas");
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    await saved(page);
    const draft = (await readDraft(request)) as Saved;
    const item = draft.pages[0]!.canvas.shapes[0]!.items as Record<string, string>[];
    const { assetId, posterId } = item[0]!;
    expect(draft.assets[assetId!]).toMatchObject({ kind: "model" });
    expect(draft.assets[posterId!]).toMatchObject({ kind: "image" });
    uploaded.push(draft.assets[assetId!]!.url, draft.assets[posterId!]!.url);
    // Drawn at the item's size in page px, whatever the editor's zoom.
    expect(await canvas.evaluate((element: HTMLCanvasElement) => element.clientWidth)).toBe(240);
    await page.screenshot({ path: `${SHOTS}/canvas-object.png` });

    await page.getByRole("button", { name: "Undo" }).click();
    await saved(page);
    expect(await shapesOf(request)).toEqual([]);
  } finally {
    for (const url of uploaded.filter((each) => each.startsWith("/uploads/")))
      rmSync(path.join(UPLOADS, path.basename(url)), { force: true });
  }
});

// On Supabase the studio runs as built, with its Content Security Policy.
test("drops a .usdz, which shows on the page as a model, with nothing blocked", async ({
  page,
  request,
}) => {
  const scene = new Scene();
  scene.add(new Mesh(new BoxGeometry(2, 1, 1), new MeshStandardMaterial({ color: 0xd4440f })));
  const usdz = Buffer.from(await new USDZExporter().parseAsync(scene)).toString("base64");
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener("securitypolicyviolation", (event) =>
      blocked.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await page.goto("/");
  await expect(ground(page)).toBeVisible();
  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "box.usdz"));
    return transfer;
  }, usdz);
  const place = at(480, 300);
  await ground(page).dispatchEvent("drop", { dataTransfer, clientX: place.x, clientY: place.y });
  const object = page.getByTestId("page").locator(".cv-object");
  await expect(object.locator("canvas")).toBeVisible({ timeout: 30_000 });
  // The canvas has drawn once its still picture has gone.
  await expect(object.locator("img")).toHaveCount(0);
  await saved(page);
  await page.screenshot({ path: `${SHOTS}/canvas-usdz.png` });

  // The box is one mesh: asked to come apart, the editor says that it cannot.
  const draft = (await readDraft(request)) as Saved;
  (draft.pages[0]!.canvas.shapes[0]!.items as { mode: string }[])[0]!.mode = "parts";
  await resetDraft(request, draft);
  await page.reload();
  const tree = page.getByRole("navigation", { name: "Pages and shapes" });
  await tree.getByRole("button", { name: "3D", exact: true }).click();
  await tree.getByRole("list", { name: "In 3D" }).getByRole("button", { name: "3D" }).click();
  await expect(page.getByText("This model has one part, so it cannot come apart.")).toBeVisible();
  for (const { url } of Object.values(((await readDraft(request)) as Saved).assets)) {
    if (url.startsWith("/uploads/"))
      rmSync(path.join(UPLOADS, path.basename(url)), { force: true });
  }
  expect(await page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual(
    [],
  );
});

const prompt = (page: Page) => page.getByRole("textbox", { name: /Claude/ });

test("fills a shape from a prompt, stops, and keeps the words after an error", async ({
  page,
  request,
}) => {
  test.skip(ON_SUPABASE, "Claude is not connected: no prompt box on Supabase");
  await resetDraft(request, canvasDraft([box("one", 96, 96, 360, 216)]));
  await page.goto("/");
  await page.getByRole("button", { name: "one", exact: true }).click();
  await expect(page.getByText("Demo: scripted answers, no AI yet")).toBeVisible();

  await prompt(page).fill("Headline with a button");
  await page.getByRole("button", { name: "Fill shape" }).click();
  await expect(page.getByText("Claude is filling this rectangle").first()).toBeVisible();
  await expect(page.getByTestId("fill-busy")).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS, "prompt-busy.png") });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(prompt(page)).toHaveValue("Headline with a button");
  await expect(page.getByRole("button", { name: "Fill shape" })).toBeVisible();

  await prompt(page).fill("demo error");
  await prompt(page).press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Claude could not answer. Try again.");
  await expect(prompt(page)).toHaveValue("demo error");
  await saved(page);
  expect(itemsOf(await shapesOf(request), "one")).toHaveLength(0);

  await prompt(page).fill("Headline with a button");
  await prompt(page).press("Enter");
  await expect(page.getByRole("button", { name: "Change shape" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Shape filled" })).toBeAttached();
  // The reveal takes a second.
  await expect(page.locator(".cv-develop")).toHaveCount(0);
  await page.screenshot({ path: path.join(SHOTS, "prompt-filled.png") });
  await expect
    .poll(async () => itemsOf(await shapesOf(request), "one").map((item) => item.type))
    .toEqual(["text", "text", "button"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => itemsOf(await shapesOf(request), "one")).toHaveLength(0);
});

test("puts a template in place of the page's shapes, as one undo step", async ({
  page,
  request,
}) => {
  await resetDraft(request, canvasDraft([box("one", 96, 96)]));
  await page.goto("/");
  await page.getByRole("button", { name: "Templates" }).click();
  const library = page.getByRole("dialog", { name: "Templates" });
  await expect(library).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });
  await library.getByRole("button", { name: /Turntable/ }).hover();
  await page.screenshot({ path: `${SHOTS}/canvas-library.png` });
  expect((await new AxeBuilder({ page }).include("[role=dialog]").analyze()).violations).toEqual(
    [],
  );
  await library.getByRole("button", { name: "Scroll", exact: true }).click();
  await expect(library.getByRole("button", { name: /Turntable/ })).toHaveCount(0);
  await library.getByRole("button", { name: /Sideways/ }).click();
  await expect(library).toHaveCount(0);
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([
    { name: "Headline" },
    { name: "Sideways gallery" },
  ]);
  await page.screenshot({ path: `${SHOTS}/canvas-library-applied.png` });
  await page.getByRole("button", { name: "Undo" }).click();
  await saved(page);
  expect(await shapesOf(request)).toMatchObject([{ id: "one" }]);
});
