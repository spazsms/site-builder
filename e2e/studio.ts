import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ON_SUPABASE, rpcAsOwner } from "./supabase.ts";

export const SHOTS = "e2e/screenshots";
export const DRAFT = "/api/sites/site_blank/draft";

export const template = (name: string) =>
  JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, `../templates/${name}.json`), "utf8"),
  ) as { site: { id: string } };
export const blank = template("blank");
/** The blank site with a section page as Home, for the section editor's tests. */
export const sectionBlank = {
  ...blank,
  pages: (blank as unknown as { pages: object[] }).pages.map((page) => ({
    ...page,
    canvas: undefined,
  })),
};
// The dev server holds one site, `site_blank`, so the demo is saved under that id.
/** A starter template saved under the dev server's one site id. */
export const starter = (name: string) => ({
  ...template(name),
  site: { ...template(name).site, id: blank.site.id },
});
export const demo = { ...template("demo"), site: { ...template("demo").site, id: blank.site.id } };

/** Puts a document in the draft, so each test starts from a known state whatever ran before. */
export async function resetDraft(request: APIRequestContext, doc: object) {
  if (ON_SUPABASE) {
    const { etag } = (await rpcAsOwner("get_draft", { site_id: "site_blank" })) as { etag: string };
    await rpcAsOwner("save_draft", { site_id: "site_blank", doc, etag });
    return;
  }
  const current = await request.get(DRAFT);
  expect(current.ok()).toBe(true);
  const saved = await request.put(DRAFT, {
    headers: { "If-Match": current.headers()["etag"]! },
    data: doc,
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

/** The saved draft, read from the backend. */
export async function readDraft(request: APIRequestContext) {
  if (ON_SUPABASE) {
    return ((await rpcAsOwner("get_draft", { site_id: "site_blank" })) as { doc: unknown }).doc;
  }
  return (await request.get(DRAFT)).json() as Promise<unknown>;
}

export const preview = (page: Page) => page.frameLocator('iframe[title="Site preview"]');
export const saveBadge = (page: Page) => page.locator("header").getByRole("status");
export const treeButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

export async function addSection(page: Page, type: string) {
  // A reveal's inspector has its own "Add section" button, so name the tree's.
  await page
    .getByRole("navigation", { name: "Pages and sections" })
    .getByRole("button", { name: "Add section" })
    .click();
  await page.getByRole("button", { name: new RegExp(`${type.replace(".", "\\.")}$`) }).click();
}

/** The blank site with one canvas page holding `shapes`, and `modals`: what the canvas editor opens. */
export const canvasDraft = (shapes: object[] = [], modals: object[] = []) => ({
  ...blank,
  modals,
  pages: [
    {
      ...(blank as unknown as { pages: object[] }).pages[0],
      sections: [],
      canvas: { w: 960, h: 1200, shapes },
    },
  ],
});

/** Presses Tab until `target` has the focus: what a keyboard user does to reach a control. */
export async function tabTo(page: Page, target: Locator, limit = 150) {
  // `evaluate` waits for a missing element until the test times out, with no word of which.
  await target.waitFor({ timeout: 10_000 });
  for (let press = 0; press < limit; press++) {
    // `count` never waits, where `evaluate` hangs on an element that has just gone.
    if (await target.and(page.locator(":focus")).count()) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab did not reach ${target.toString()} in ${limit} presses`);
}
