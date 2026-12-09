import { expect, test as setup } from "@playwright/test";

// A cold dev server optimises its dependencies on the first page and reloads it, which can take
// longer than a test's wait on a busy runner. Load the studio once before the specs.
setup("the studio's dev server is warm", async ({ page }) => {
  setup.setTimeout(120_000);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Sign in to the studio" }).or(page.getByRole("banner")),
  ).toBeVisible({ timeout: 90_000 });
});
