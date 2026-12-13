import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "./site.ts";

// Runs on the hostile export only (`npm run e2e:export` makes it): the demo with markup in every text
// prop. Nothing may run, no dialog may open, and the markup must show as plain text.
test.skip(!process.env.E2E_HOSTILE, "needs the hostile export, made by npm run e2e:export");

const demo = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../templates/demo.json"), "utf8"),
) as { pages: { path: string }[] };

for (const { path: pagePath } of demo.pages) {
  test(`${pagePath} shows markup as text and runs nothing`, async ({ page }) => {
    let dialogs = 0;
    page.on("dialog", (dialog) => {
      dialogs++;
      void dialog.dismiss();
    });
    await page.goto(pagePath);
    // A missing export would answer 404 and pass every check below: be sure the page is there.
    await expect(page).toHaveTitle(/\S/);
    // Scroll through, so every lazy scene and its cards mount.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    });
    await page.waitForLoadState("networkidle");

    const state = await page.evaluate(() => ({
      ran: "__p" in window,
      handlers: document.querySelectorAll("[onerror], [onload], [onclick], [onmouseover]").length,
      // Only the page's own scripts: a payload that became a script would add one with its text.
      payloadScripts: [...document.scripts].filter((script) =>
        /<script>__p=1|<img onerror/.test(script.text),
      ).length,
      markupElements: document.querySelectorAll("body img[onerror], body svg[onload]").length,
      // textContent, not innerText: the CSS may change case or hide a scene's cards.
      text: document.querySelector("#main-content")?.textContent ?? "",
    }));
    expect(state.ran).toBe(false);
    expect(state.handlers).toBe(0);
    expect(state.payloadScripts).toBe(0);
    expect(state.markupElements).toBe(0);
    expect(dialogs).toBe(0);
    // The home page has text props, and the payload is there as the words it is.
    if (pagePath === "/") expect(state.text).toContain("<script>__p=1</script>");
  });
}
