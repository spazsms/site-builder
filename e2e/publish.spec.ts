import { expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import type { Server } from "node:http";
import path from "node:path";
import { buildDrone } from "../packages/three-kit/scripts/drone.ts";
import { serve } from "./serve.ts";
import { test, watchCsp } from "./site.ts";
import {
  canvasDraft,
  demo,
  resetDraft,
  saveBadge,
  SHOTS,
  treeButton,
  sectionBlank,
} from "./studio.ts";
import { forcedRpc, resetSupabase, rpcAsOwner, seedUser } from "./supabase.ts";

/**
 * The Phase 4 exit gate, on local Supabase and the asset pipeline (`npm run e2e:supabase`): an owner
 * uploads a model, publishes an edit with a diff summary, exports the site and serves the export,
 * a visitor sends its contact form, the owner reads it in Submissions and rolls back, and a second
 * export shows the old heading. An editor can neither see nor call publish.
 */
test.describe.configure({ mode: "serial" });

const SITE = "site_blank";
const OUT = path.resolve(import.meta.dirname, "results/publish-export");
const PORT = 3200;
const OLD_HEADING = "Questions about Kestrel?";
const NEW_HEADING = "Gate heading from the studio";

const servers: Server[] = [];
test.afterAll(async () => {
  for (const server of servers) server.close();
  rmSync(OUT, { recursive: true, force: true });
  await resetSupabase();
});

/** `npm run export` against the local stack, then a static server over the result (and nothing else). */
function exportAndServe() {
  const run = spawnSync(
    "npm",
    ["run", "export", "--", "--adapter=supabase", `--site=${SITE}`, `--out=${OUT}`],
    { cwd: path.resolve(import.meta.dirname, ".."), encoding: "utf8" },
  );
  expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
  const server = serve(PORT, OUT);
  servers.push(server);
  return `http://127.0.0.1:${PORT}/`;
}

test("an owner publishes, exports, collects a form submission and rolls back", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(480_000);
  await resetSupabase();
  await resetDraft(request, demo);
  // The live site starts as the demo: the version to roll back to.
  await rpcAsOwner("publish", { site_id: SITE, note: "Baseline" });
  await page.goto("/");

  // A model goes through the asset pipeline: the row shows both sizes.
  await page.getByRole("button", { name: "Media" }).click();
  const library = page.getByRole("dialog", { name: "Media library" });
  await library.getByLabel("Upload file").setInputFiles({
    name: "gate-drone.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.from(await buildDrone()),
  });
  await expect(library.getByRole("listitem").filter({ hasText: "gate-drone" })).toContainText(
    /model · \d+ KB → \d+ KB after optimisation/,
  );
  await page.keyboard.press("Escape");

  // One edit, published: the summary names that section.
  await treeButton(page, "Call to action").click();
  await page.getByLabel("Heading", { exact: true }).fill(NEW_HEADING);
  await page.getByRole("button", { name: "Publish" }).click();
  const dialog = page.getByRole("dialog", { name: "Publish" });
  await expect(dialog.getByText(/^Changed: .*Call to action/)).toBeVisible();
  await dialog.getByLabel("Note (optional)").fill("Gate edit");
  await page.screenshot({ path: `${SHOTS}/publish-gate-diff.png` });
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toBeHidden();
  await expect(saveBadge(page)).toHaveText("Published");

  // The export is static files: the new heading shows, and the visitor's form reaches the backend.
  const visitor = await browser.newContext();
  const site = await visitor.newPage();
  // The export carries its own policy: the form's call to the backend must pass it.
  const violations = await watchCsp(site);
  await site.goto(exportAndServe());
  await expect(site.getByRole("heading", { name: NEW_HEADING })).toBeVisible();
  await site.getByLabel(/^Name/).fill("Gate Visitor");
  await site.getByLabel(/^Email/).fill("gate-visitor@example.com");
  await site.getByRole("button", { name: "Send message" }).click();
  await expect(site.getByRole("status")).toContainText("Thanks");
  expect(violations).toEqual([]);

  // The owner reads it in Submissions.
  await page.getByRole("button", { name: "Submissions" }).click();
  const submissions = page.getByRole("dialog", { name: "Submissions" });
  await expect(submissions).toContainText("gate-visitor@example.com");
  await expect(submissions).toContainText("Gate Visitor");
  await page.screenshot({ path: `${SHOTS}/publish-gate-submissions.png` });
  await page.keyboard.press("Escape");

  // Back to the baseline, and the next export has the old heading.
  await page.getByRole("button", { name: "History" }).click();
  const history = page.getByRole("dialog", { name: "History" });
  await history
    .getByRole("listitem")
    .filter({ hasText: "Baseline" })
    .getByRole("button", { name: /Roll back/ })
    .click();
  await page
    .getByRole("dialog", { name: "Roll back?" })
    .getByRole("button", { name: "Roll back" })
    .click();
  await expect(history).toBeHidden();

  const again = await visitor.newPage();
  servers.pop()?.close();
  await again.goto(exportAndServe());
  await expect(again.getByRole("heading", { name: OLD_HEADING })).toBeVisible();
  await expect(again.getByRole("heading", { name: NEW_HEADING })).toHaveCount(0);
});

/** A page with a button that opens a modal, and in the modal a sign-up form. */
const preorder = () => {
  const item = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });
  const button = (id: string, label: string, action: object) => ({
    ...item(id, 24, 120, 240, 48),
    type: "button",
    label,
    look: "filled",
    size: "m",
    bg: null,
    fg: null,
    radius: 16,
    action,
  });
  const shape = (id: string, w: number, h: number, items: object[]) => ({
    id,
    type: "rect",
    name: id,
    x: 24,
    y: 24,
    w,
    h,
    pinned: true,
    fill: null,
    points: [],
    items,
  });
  return canvasDraft(
    [
      shape("hero", 480, 240, [
        {
          ...item("headline", 24, 24, 432, 72),
          type: "text",
          role: "title",
          text: "Small enough to lose.",
          font: null,
          size: 32,
          color: null,
          align: "left",
          wrap: true,
          action: { type: "none" },
        },
        button("open", "Pre-order Mote", { type: "modal", modalId: "m-preorder" }),
      ]),
    ],
    [
      {
        id: "m-preorder",
        name: "Pre-order",
        frame: {
          w: 480,
          h: 336,
          shapes: [
            shape("signup", 432, 288, [
              {
                ...item("email", 24, 24, 384, 76),
                type: "field",
                name: "email",
                label: "Email",
                input: "email",
                required: true,
              },
              button("send", "Tell me when it ships", { type: "form" }),
            ]),
          ],
        },
      },
    ],
  );
};

test("a sign-up form in a modal stores one submission, which the studio lists", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  for (const server of servers.splice(0)) server.close();
  await resetSupabase();
  await resetDraft(request, preorder());
  await rpcAsOwner("publish", { site_id: SITE, note: "Pre-order" });

  // A visitor opens the modal from the button and sends the form; the export's policy lets it.
  const visitor = await browser.newContext();
  const site = await visitor.newPage();
  const violations = await watchCsp(site);
  await site.goto(exportAndServe());
  await site.getByRole("button", { name: "Pre-order Mote" }).click();
  const modal = site.getByRole("dialog", { name: "Pre-order" });
  await expect(modal).toBeVisible();
  await modal.getByLabel(/^Email/).fill("modal-visitor@example.com");
  await modal.getByRole("button", { name: "Tell me when it ships" }).click();
  await expect(modal.getByRole("status")).toContainText("Thanks");
  expect(violations).toEqual([]);

  // The owner finds it in Submissions, under the form of the shape that held the fields.
  await page.goto("/");
  await page.getByRole("button", { name: /site menu/ }).click();
  await page.getByRole("button", { name: "Form submissions" }).click();
  const submissions = page.getByRole("dialog", { name: "Submissions" });
  await expect(submissions).toContainText("modal-visitor@example.com");
  await expect(submissions).toContainText("signup");
  await expect(submissions.getByText("modal-visitor@example.com")).toHaveCount(1);
});

test("builds a headline, previews it at 390 px, publishes and rolls back", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  for (const server of servers.splice(0)) server.close();
  await resetSupabase();
  await resetDraft(request, preorder());
  await rpcAsOwner("publish", { site_id: SITE, note: "Baseline" });
  await page.goto("/");

  // Build: the headline is edited where it is listed, as in the canvas editor's own spec.
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  await list.getByRole("button", { name: "hero", exact: true }).click();
  await list.getByRole("button", { name: "Small enough to lose." }).click();
  await list.getByRole("button", { name: "Small enough to lose." }).click();
  await expect(page.getByRole("textbox", { name: "Text" })).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Pre-orders are open");
  await page.keyboard.press("Escape");
  await expect(saveBadge(page)).toHaveText("Draft saved", { timeout: 15_000 });

  // Preview: the phone width, a button that opens the modal, and a form that sends nothing.
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Preview" });
  await preview.getByRole("radio", { name: "Phone" }).click();
  const frame = page.frameLocator('iframe[title="Site preview"]');
  await expect(frame.getByText("Pre-orders are open")).toBeVisible();
  const box = await preview.locator("iframe").boundingBox();
  expect(Math.round(box!.width)).toBe(390);
  await page.screenshot({ path: `${SHOTS}/step-15-preview.png` });
  await frame.getByRole("button", { name: "Pre-order Mote" }).click();
  const modal = frame.getByRole("dialog", { name: "Pre-order" });
  await expect(modal).toBeVisible();
  await modal.getByLabel(/^Email/).fill("preview@example.com");
  await modal.getByRole("button", { name: "Tell me when it ships" }).click();
  await expect(modal.getByText(/Preview only/)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/step-15-modal-open.png` });
  await preview.getByRole("button", { name: "Back to editing" }).click();
  await expect(preview).toBeHidden();

  // Publish: the checks are clean, and the edit is the one change.
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Publish" });
  await expect(dialog.getByRole("region", { name: "Checks" })).toContainText(
    "Every button leads somewhere",
  );
  await expect(dialog.getByText(/^Changed: .*hero/)).toBeVisible();
  await dialog.getByLabel("Note (optional)").fill("Headline");
  await page.screenshot({ path: `${SHOTS}/step-15-publish.png` });
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toBeHidden();
  await expect(saveBadge(page)).toHaveText("Published");

  // Roll back to the baseline: the export has the old headline.
  await page.getByRole("button", { name: /site menu/ }).click();
  await page.getByRole("button", { name: "Version history" }).click();
  const history = page.getByRole("dialog", { name: "History" });
  await expect(history.getByRole("listitem").filter({ hasText: "Headline" })).toBeVisible();
  await history
    .getByRole("listitem")
    .filter({ hasText: "Baseline" })
    .getByRole("button", { name: /Roll back/ })
    .click();
  await page
    .getByRole("dialog", { name: "Roll back?" })
    .getByRole("button", { name: "Roll back" })
    .click();
  await expect(history).toBeHidden();
  const site = await (await browser.newContext()).newPage();
  await site.goto(exportAndServe());
  await expect(site.getByText("Small enough to lose.")).toBeVisible();
  await expect(site.getByText("Pre-orders are open")).toHaveCount(0);
});

test("an editor has no Publish button, and publish answers 403", async ({
  browser,
  baseURL,
  request,
}) => {
  await resetSupabase();
  // The seeded Home is a canvas page: this checks the section editor's top bar.
  await resetDraft(request, sectionBlank);
  // A context of its own: the project's signed-in state is the owner's.
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto("/sign-in");
  const editor = seedUser("editor");
  await page.getByLabel("Email").fill(editor.email);
  await page.getByLabel("Password").fill(editor.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("header").getByText("editor", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Submissions" })).toHaveCount(0);
  expect(await forcedRpc("editor", "publish", { site_id: SITE, note: null })).toBe(403);
  expect(await forcedRpc("editor", "list_submissions", { site_id: SITE })).toBe(403);
});
