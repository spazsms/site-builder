import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { addSection, resetDraft, saveBadge, sectionBlank, treeButton } from "./studio.ts";
import { test } from "./site.ts";
import { localSupabase, resetSupabase, seedUser } from "./supabase.ts";

// The seeded Home is a canvas page, and these tests use the section editor.
test.beforeEach(async ({ request }) => {
  await resetSupabase();
  await resetDraft(request, sectionBlank);
});

async function signIn(page: Page, role: Parameters<typeof seedUser>[0]) {
  const user = seedUser(role);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** `list_members` straight to the API with the user's own token, as a tampered client would. */
async function forcedListMembers(role: Parameters<typeof seedUser>[0]) {
  const { url, key } = localSupabase();
  const headers = { apikey: key, "Content-Type": "application/json" };
  const session = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers,
    body: JSON.stringify(seedUser(role)),
  });
  const { access_token } = (await session.json()) as { access_token: string };
  const res = await fetch(`${url}/rest/v1/rpc/list_members`, {
    method: "POST",
    headers: { ...headers, Authorization: `Bearer ${access_token}` },
    body: JSON.stringify({ site_id: "site_blank" }),
  });
  return res.status;
}

test("signs in, edits, saves and signs out", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, "editor");
  await expect(page.locator("header").getByText("editor", { exact: true })).toBeVisible();
  await addSection(page, "content.hero");
  await page.getByLabel("Heading", { exact: true }).fill("Saved to Supabase");
  await expect(saveBadge(page)).toHaveText(/Draft saved/);

  // The session survives a reload, and the draft came from the database.
  await page.reload();
  await treeButton(page, "Hero").click();
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("Saved to Supabase");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the sign-in page has no accessibility violations, with and without an error", async ({
  page,
}) => {
  const scan = async () =>
    (
      await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze()
    ).violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`);
  await page.goto("/sign-in");
  expect(await scan(), "sign-in").toEqual([]);
  await page.getByLabel("Email").fill(seedUser("owner").email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  // The refusal is announced (role=alert) and the page is still accessible with it showing.
  await expect(page.getByRole("alert")).toHaveText("Wrong email or password");
  expect(await scan(), "sign-in with an error").toEqual([]);
});

test("a wrong password is refused inline", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(seedUser("owner").email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Wrong email or password");
});

test("a 401 mid-session returns to sign-in and keeps the unsaved edits", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, "owner");
  await addSection(page, "content.hero");
  await expect(saveBadge(page)).toHaveText(/Draft saved/);
  // The session ends (as when it is revoked): the next save goes out signed out and gets a 401.
  await page.evaluate(() => localStorage.clear());
  await page.getByLabel("Heading", { exact: true }).fill("Kept across sign-in");
  await expect(page).toHaveURL(/\/sign-in\?expired=1$/);
  await expect(page.getByRole("status")).toContainText("Your session ended");
  await signIn(page, "owner");
  await expect(saveBadge(page)).toHaveText(/Draft saved/);
  await page.reload();
  await treeButton(page, "Hero").click();
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("Kept across sign-in");
});

test("an owner changes a role in the members panel", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, "owner");
  await page.getByRole("button", { name: "Members" }).click();
  const viewer = page.getByRole("radiogroup", { name: "Role of Local viewer" });
  await viewer.getByRole("radio", { name: "editor" }).click();
  await expect(viewer.getByRole("radio", { name: "editor" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const owner = page.getByRole("radiogroup", { name: "Role of Local owner" });
  await owner.getByRole("radio", { name: "admin" }).click();
  await expect(page.getByRole("alert")).toHaveText("A site needs at least one owner.");
});

test("an editor sees no members panel, and a forced call gets 403", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, "editor");
  await expect(page.locator("header").getByText("editor", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Members" })).toHaveCount(0);
  expect(await forcedListMembers("editor")).toBe(403);
});
