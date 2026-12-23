import { expect, test as setup } from "@playwright/test";
import { OWNER_STATE, resetSupabase, seedUser } from "./supabase.ts";

// The studio specs run signed in as the seed owner (on Supabase only): sign in once, keep the state.
setup("signs in as the owner", async ({ page }) => {
  await resetSupabase();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(seedUser("owner").email);
  await page.getByLabel("Password").fill(seedUser("owner").password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // The seeded Home is a canvas page: its editor shows the site menu.
  await expect(page.getByRole("button", { name: /site menu/ })).toBeVisible();
  await page.context().storageState({ path: OWNER_STATE });
});
