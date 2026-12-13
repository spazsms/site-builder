import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./site.ts";
import { demo, blank, resetDraft, saveBadge } from "./studio.ts";

/** Axe over the studio itself: the preview is the public site, which has its own spec. */
const scan = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .exclude('iframe[title="Site preview"]')
      .analyze()
  ).violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`);

/** Presses Tab until `target` has the focus: what a keyboard user does to reach a control. */
async function tabTo(page: Page, target: Locator, limit = 150) {
  for (let press = 0; press < limit; press++) {
    if (await target.evaluate((node) => node === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab did not reach ${target.toString()} in ${limit} presses`);
}

/** Every panel the top bar opens; the ones a role cannot see are skipped. */
const PANELS = [
  { button: "Media", dialog: "Media library" },
  { button: "History", dialog: "History" },
  { button: "Submissions", dialog: "Submissions" },
  { button: "Members", dialog: "Members" },
  { button: "Publish", dialog: "Publish" },
];

test("the studio has no serious axe violation on any surface, and dialogs give focus back", async ({
  page,
  request,
}) => {
  await resetDraft(request, demo);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Pages and sections" })).toBeVisible();
  expect(await scan(page), "editor").toEqual([]);

  // A section selected, so the inspector shows its fields.
  await page
    .getByRole("navigation", { name: "Pages and sections" })
    .getByRole("button")
    .nth(1)
    .click();
  expect(await scan(page), "editor with a section selected").toEqual([]);

  // The opener is focused first (a keyboard user's way in), opens with Enter, closes with Escape.
  const opened: string[] = [];
  const openers = [
    ...PANELS.map(({ button, dialog }) => ({
      opener: page.locator("header").getByRole("button", { name: button, exact: true }),
      dialog,
    })),
    {
      opener: page
        .getByRole("navigation", { name: "Pages and sections" })
        .getByRole("button", { name: "Add section" }),
      dialog: "Add section",
    },
  ];
  for (const { opener, dialog } of openers) {
    if (!(await opener.count())) continue;
    opened.push(dialog);
    await opener.focus();
    await page.keyboard.press("Enter");
    const open = page.getByRole("dialog", { name: dialog });
    await expect(open, dialog).toBeVisible();
    // Focus is inside the dialog, and Tab cannot leave it.
    await expect(open.locator(":focus"), `${dialog}: focus starts inside`).toHaveCount(1);
    for (let press = 0; press < 40; press++) {
      await page.keyboard.press("Tab");
      expect(
        await open.evaluate((node) => node.contains(document.activeElement)),
        `${dialog}: Tab ${press + 1} left the dialog`,
      ).toBe(true);
    }
    expect(await scan(page), dialog).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(open).toBeHidden();
    await expect(opener, `${dialog}: focus returns to its button`).toBeFocused();
  }
  // Media, History, Add section and Publish exist for every role on every backend.
  expect(opened).toEqual(expect.arrayContaining(["Media library", "Add section"]));
});

test("a keyboard alone adds, reorders, edits, undoes and publishes", async ({ page, request }) => {
  await resetDraft(request, blank);
  await page.goto("/");
  const tree = page.getByRole("navigation", { name: "Pages and sections" });

  // Add two sections from the picker.
  for (const type of ["content.hero", "content.faq"]) {
    const add = tree.getByRole("button", { name: "Add section" });
    await tabTo(page, add);
    await page.keyboard.press("Enter");
    const choice = page.getByRole("dialog", { name: "Add section" }).getByRole("button", {
      name: new RegExp(`${type.replace(".", "\\.")}$`),
    });
    await tabTo(page, choice);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Add section" })).toBeHidden();
  }
  const order = () =>
    page
      .getByRole("button", { name: /^Reorder / })
      .evaluateAll((handles) =>
        handles.map((handle) => handle.getAttribute("aria-label")!.replace("Reorder ", "")),
      );
  expect(await order()).toEqual(["Hero", "FAQ"]);

  // Move the FAQ above the Hero with the drag handle: Space picks up, arrows move, Space drops.
  await tabTo(page, page.getByRole("button", { name: "Reorder FAQ" }));
  await page.keyboard.press("Space");
  const announced = page.locator('[id^="DndLiveRegion"]');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(300);
    if ((await announced.textContent()) === "FAQ is over position 1 of 2.") break;
  }
  await expect(announced).toHaveText("FAQ is over position 1 of 2.");
  await page.keyboard.press("Space");
  await expect.poll(order).toEqual(["FAQ", "Hero"]);

  // Edit the Hero's heading, reached by Tab.
  await page.getByRole("button", { name: "Hero", exact: true }).focus();
  await page.keyboard.press("Enter");
  const heading = page.getByLabel("Heading", { exact: true });
  await tabTo(page, heading);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Typed without a mouse");
  await expect(saveBadge(page)).toHaveText("Draft saved");

  // Undo from the top bar by keyboard; a change of status is announced in the same live region.
  const undo = page.getByRole("button", { name: "Undo" });
  await tabTo(page, undo);
  await page.keyboard.press("Enter");
  await expect(heading).not.toHaveValue("Typed without a mouse");

  // Publish: open, confirm, and the badge (a live region) says so.
  const publish = page.locator("header").getByRole("button", { name: "Publish", exact: true });
  await tabTo(page, publish);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Publish" });
  const confirm = dialog.getByRole("button", { name: "Publish", exact: true });
  await tabTo(page, confirm);
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(saveBadge(page)).toHaveText("Published");
  await expect(publish).toBeFocused();
});
