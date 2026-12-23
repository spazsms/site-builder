import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { test } from "./site.ts";
import { mkdirSync } from "node:fs";
import { buildDrone } from "../packages/three-kit/scripts/drone.ts";
import {
  addSection,
  sectionBlank,
  demo,
  preview,
  readDraft,
  resetDraft,
  saveBadge,
  SHOTS,
  treeButton,
} from "./studio.ts";

/** The section tree's labels, top to bottom (the handles are named `Reorder <label>`). */
const order = (page: Page) =>
  page
    .getByRole("button", { name: /^Reorder / })
    .evaluateAll((handles) =>
      handles.map((handle) => handle.getAttribute("aria-label")!.replace("Reorder ", "")),
    );

/** Skips a test on the phone project: those only check the layout and accessibility. */
const desktopOnly = () =>
  test.skip(test.info().project.name !== "studio", "needs the desktop layout");

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test("adds a section, edits it and sees it in the preview", async ({ page, request }) => {
  desktopOnly();
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await expect(page.getByText("No sections yet.")).toBeVisible();
  await addSection(page, "content.hero");
  await expect(treeButton(page, "Hero")).toHaveAttribute("aria-current", "true");
  await page.getByLabel("Heading", { exact: true }).fill("Edited in the studio");
  await expect(preview(page).getByRole("heading", { name: "Edited in the studio" })).toBeVisible();
});

test("reload keeps the draft", async ({ page, request }) => {
  desktopOnly();
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await addSection(page, "content.hero");
  await page.getByLabel("Heading", { exact: true }).fill("Still here after a reload");
  await expect(saveBadge(page)).toHaveText("Unsaved changes");
  await expect(saveBadge(page)).toHaveText("Draft saved");
  await page.reload();
  await treeButton(page, "Hero").click();
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue(
    "Still here after a reload",
  );
});

test("reorders sections with the keyboard and undoes it", async ({ page, request }) => {
  desktopOnly();
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await addSection(page, "content.hero");
  await addSection(page, "content.faq");
  await addSection(page, "content.cta");
  const added = ["Hero", "FAQ", "Call to action"];
  expect(await order(page)).toEqual(added);

  // Space picks up, arrows move, Space drops (the handle is the only activator). How many Downs
  // move one place depends on when dnd-kit has measured the rows (two locally, one on CI), so press
  // until its own announcement says Hero is over position 2, and drop there.
  await page.getByRole("button", { name: "Reorder Hero" }).focus();
  await page.keyboard.press("Space");
  const announced = page.locator('[id^="DndLiveRegion"]');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    if ((await announced.textContent()) === "Hero is over position 2 of 3.") break;
  }
  await expect(announced).toHaveText("Hero is over position 2 of 3.");
  await page.keyboard.press("Space");
  await expect.poll(() => order(page)).toEqual(["FAQ", "Hero", "Call to action"]);

  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => order(page)).toEqual(added);
});

test("captures a viewpoint from the preview camera", async ({ page, request }) => {
  desktopOnly();
  test.slow();
  await resetDraft(request, demo);
  await page.goto("/");
  await treeButton(page, "Orbit showcase").click();
  const stops = page.getByRole("button", { name: /^\d+\. / });
  const before = await stops.count();
  expect(before).toBeGreaterThan(1);

  // The scene draws on one canvas once its model has loaded, which removes the poster.
  const orbit = preview(page).locator("#orbit");
  await orbit.scrollIntoViewIfNeeded();
  await preview(page).locator("canvas").waitFor();
  await preview(page).locator("#orbit > div > img").waitFor({ state: "detached" });

  await page.getByRole("button", { name: "Orbit mode" }).click();
  // Drag to turn the camera, so a capture can be told from the default pose (angle 0, height 80).
  const frame = (await page.locator('iframe[title="Site preview"]').boundingBox())!;
  const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x + 150, middle.y + 40, { steps: 10 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Add viewpoint" }).click();
  await expect(stops).toHaveCount(before + 1);
  await expect(
    page.getByRole("heading", { name: new RegExp(`^Viewpoint ${before + 1}`) }),
  ).toBeVisible();
  await expect(page.getByLabel("Angle (°)")).not.toHaveValue("0");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the studio has no accessibility violations", async ({ page, request }) => {
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await addSection(page, "content.hero");
  // The preview is the public site, which has its own accessibility spec.
  const scan = () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .exclude('iframe[title="Site preview"]')
      .analyze();
  const found = (await scan()).violations.map(({ id, nodes }) => `${id}: ${nodes.length}`);
  expect(found).toEqual([]);

  await page.getByRole("button", { name: "Add section" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const withPicker = (await scan()).violations.map(({ id, nodes }) => `${id}: ${nodes.length}`);
  expect(withPicker).toEqual([]);
});

test("screenshot of the editor", async ({ page, request }, info) => {
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await addSection(page, "content.hero");
  await page.getByLabel("Heading", { exact: true }).fill("Screenshot heading");
  await expect(preview(page).getByRole("heading", { name: "Screenshot heading" })).toBeVisible();
  await expect(saveBadge(page)).toHaveText("Draft saved");
  // Saved for a person to look at (CI uploads them); not compared pixel by pixel.
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-editor.png`, fullPage: true });
});

test("publishes with a diff summary, then rolls back to the first version", async ({
  page,
  request,
}) => {
  desktopOnly();
  await resetDraft(request, sectionBlank);
  await page.goto("/");
  await addSection(page, "content.hero");
  await page.getByLabel("Heading", { exact: true }).fill("Published from the studio");
  // Publish at once: the dialog saves the pending edit before it compares.
  await expect(saveBadge(page)).toHaveText("Unsaved changes");
  await page.getByRole("button", { name: "Publish" }).click();
  const dialog = page.getByRole("dialog", { name: "Publish" });
  await expect(dialog.getByText(/^Added: .*Hero/)).toBeVisible();
  await dialog.getByLabel("Note (optional)").fill("First hero");
  await page.screenshot({ path: `${SHOTS}/studio-publish-dialog.png` });
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toBeHidden();
  await expect(saveBadge(page)).toHaveText("Published");

  // Unchanged since: nothing to publish.
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByText(/Nothing to publish/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Publish" })).toBeDisabled();
  await page.keyboard.press("Escape");

  // A second version, then back to the first.
  await page.getByLabel("Heading", { exact: true }).fill("Second version");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByText(/^Changed: .*Hero/)).toBeVisible();
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toBeHidden();
  await expect(preview(page).getByRole("heading", { name: "Second version" })).toBeVisible();

  await page.getByRole("button", { name: "History" }).click();
  const history = page.getByRole("dialog", { name: "History" });
  const first = history.getByRole("listitem").filter({ hasText: "First hero" }).first();
  await first.getByRole("button", { name: /Roll back/ }).click();
  const confirm = page.getByRole("dialog", { name: "Roll back?" });
  await page.screenshot({ path: `${SHOTS}/studio-rollback-confirm.png` });
  await confirm.getByRole("button", { name: "Roll back" }).click();
  await expect(history).toBeHidden();

  await expect(
    preview(page).getByRole("heading", { name: "Published from the studio" }),
  ).toBeVisible();
  await expect(saveBadge(page)).toHaveText("Published");
  // The backend's draft is the old version, and it stays so: no autosave writes over it.
  await page.waitForTimeout(4000);
  expect(JSON.stringify(await readDraft(request))).toContain("Published from the studio");
  await page.getByRole("button", { name: "History" }).click();
  await expect(history.getByRole("listitem").first()).toContainText("Rollback to");
});

test("uploads a model, shows both sizes and sets a poster from the preview", async ({
  page,
  request,
}) => {
  desktopOnly();
  test.slow();
  await resetDraft(request, demo);
  await page.goto("/");

  // The upload goes through the asset pipeline: the row shows what it saved.
  await page.getByRole("button", { name: "Media" }).click();
  const library = page.getByRole("dialog", { name: "Media library" });
  await library.getByLabel("Upload file").setInputFiles({
    name: "drone-as-built.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.from(await buildDrone()),
  });
  await expect(library.getByRole("listitem").filter({ hasText: "drone-as-built" })).toContainText(
    /model · \d+ KB → \d+ KB after optimisation/,
  );
  await page.screenshot({ path: `${SHOTS}/studio-media-optimised.png` });
  await page.keyboard.press("Escape");

  // The orbit showcase's model card, with the demo model's two sizes.
  await treeButton(page, "Orbit showcase").click();
  await expect(page.getByText("175 KB → 42 KB after optimisation")).toBeVisible();
  await expect(page.getByText("Under the 5 MB budget")).toBeVisible();

  // The scene draws on one canvas once its model has loaded, which removes the poster.
  await preview(page).locator("#orbit").scrollIntoViewIfNeeded();
  await preview(page).locator("canvas").waitFor();
  await preview(page).locator("#orbit > div > img").waitFor({ state: "detached" });
  const useView = page.getByRole("button", { name: "Use this view as poster" });
  await useView.click();
  await expect(page.getByRole("button", { name: "Capturing…" })).toBeHidden();
  await expect(useView).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/studio-model-card-poster.png` });

  // The poster is a new file, saved with the draft.
  type Saved = { assets: Record<string, { poster?: string }> };
  await expect
    .poll(async () => ((await readDraft(request)) as Saved).assets.ast_kestrel?.poster)
    .toMatch(/\.webp$/);
  const poster = ((await readDraft(request)) as Saved).assets.ast_kestrel!.poster!;
  const file = await request.get(new URL(poster, "http://127.0.0.1:3100").href);
  expect(file.ok()).toBe(true);
  const bytes = await file.body();
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP");

  // The picture shows the model: a good part of it is drawn, not a transparent canvas.
  const drawn = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/webp;base64,${data}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let opaque = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! > 0) opaque++;
    return opaque / (image.width * image.height);
  }, bytes.toString("base64"));
  expect(drawn).toBeGreaterThan(0.01);

  // One undo step takes the poster back to the demo's.
  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(async () => ((await readDraft(request)) as Saved).assets.ast_kestrel?.poster)
    .toMatch(/kestrel-poster\.jpg$/);
});
