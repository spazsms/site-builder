import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

export const SHOTS = "e2e/screenshots";
export const DRAFT = "/api/sites/site_blank/draft";

export const template = (name: string) =>
  JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, `../templates/${name}.json`), "utf8"),
  ) as { site: { id: string } };
export const blank = template("blank");
// The dev server holds one site, `site_blank`, so the demo is saved under that id.
export const demo = { ...template("demo"), site: { ...template("demo").site, id: blank.site.id } };

/** Puts a document in the draft, so each test starts from a known state whatever ran before. */
export async function resetDraft(request: APIRequestContext, doc: object) {
  const current = await request.get(DRAFT);
  expect(current.ok()).toBe(true);
  const saved = await request.put(DRAFT, {
    headers: { "If-Match": current.headers()["etag"]! },
    data: doc,
  });
  expect(saved.ok(), await saved.text()).toBe(true);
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
