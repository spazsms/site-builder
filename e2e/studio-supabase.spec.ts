import { expect, test, type Page } from "@playwright/test";
import { addSection, saveBadge, treeButton } from "./studio.ts";
import { resetSupabase, seedUser } from "./supabase.ts";

test.beforeEach(() => resetSupabase());

async function signIn(page: Page, role: Parameters<typeof seedUser>[0]) {
  const user = seedUser(role);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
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
