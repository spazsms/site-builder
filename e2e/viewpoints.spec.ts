import { expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  disableWebgl,
  drawnPixels,
  scrollToStation,
  showStation,
  test,
  waitForModel,
  watchErrors,
} from "./site.ts";
import { readTemplate } from "./templates.ts";

// The viewpoint checks of orbit.spec.ts, journey.spec.ts and reveal.spec.ts for any template: every scene section
// of the template under test (`E2E_TEMPLATE`, default demo; the site must be built or exported from
// it), on the desktop and phone projects. Screenshots go to e2e/screenshots for a person to look at.
const TEMPLATE = process.env.E2E_TEMPLATE ?? "demo";
const SHOTS = "e2e/screenshots";
const SCENES = ["scene.orbit", "scene.journey", "scene.reveal"];

const scenes = readTemplate(TEMPLATE).pages.flatMap(({ path, sections }) =>
  sections
    .filter(({ type }) => SCENES.includes(type))
    .map((section) => ({
      path,
      id: section.id,
      type: section.type,
      count: viewpointCount(section.props),
    })),
);

function viewpointCount(props: Record<string, unknown>) {
  const list = (props.stations ?? props.milestones ?? props.sections) as unknown[] | undefined;
  return list?.length ?? 0;
}

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

for (const { path, id, type, count } of scenes) {
  test(`${TEMPLATE} ${id}: every viewpoint shows its card and a drawn scene`, async ({
    page,
  }, info) => {
    const errors = watchErrors(page);
    await page.goto(path);
    await waitForModel(page, id);
    for (let index = 0; index < count; index++) {
      await showStation(page, id, index);
      const active = page.locator(`#${id} li[data-active=true]`);
      await expect(active).toHaveCount(1);
      await expect(active.locator("h2")).toBeVisible();
      expect(await drawnPixels(page)).toBeGreaterThan(2000);
      await page.screenshot({
        path: `${SHOTS}/${TEMPLATE}-${info.project.name}-${id}-${index + 1}.png`,
      });
    }
    if (type === "scene.reveal") {
      // Halfway between two sections the object swells to cover the screen.
      const settled = await drawnPixels(page);
      await scrollToStation(page, id, 0.5);
      await page.waitForTimeout(1500);
      expect(await drawnPixels(page)).toBeGreaterThan(settled);
    }
    expect(errors).toEqual([]);
  });

  test(`${TEMPLATE} ${id}: without WebGL the poster and every card stay readable`, async ({
    page,
  }) => {
    await disableWebgl(page);
    await page.goto(path);
    const section = page.locator(`#${id}`);
    const poster = section.locator("img").first();
    await expect(poster).toBeVisible();
    expect(await poster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(section.locator("h2")).toHaveCount(count);
    await expect(section.locator("h2").first()).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
  });
}
