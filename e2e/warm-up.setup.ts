import { expect, test as setup } from "@playwright/test";

// A cold dev server optimises its dependencies on the first page and reloads it; on a busy runner
// that first page can stay stuck. Load the studio until it shows, before the specs.
setup("the studio's dev server is warm", async ({ page }) => {
  setup.setTimeout(150_000);
  const ready = page
    .getByRole("heading", { name: "Sign in to the studio" })
    .or(page.getByRole("banner"));
  await expect(async () => {
    await page.goto("/");
    await expect(ready).toBeVisible({ timeout: 20_000 });
  }).toPass({ timeout: 140_000 });
});
