import { expect } from "@playwright/test";
import { showStation, test, waitForModel } from "./site.ts";

// The device reports the same cores and memory however slow it runs, so the tier alone cannot catch
// a phone that cannot keep up: the canvas watches its own frame time and lowers the pixel ratio.
// A retina screen: the canvas starts at a pixel ratio of 2 and must come down by itself.
test.use({ deviceScaleFactor: 2 });

test("a 6x slower CPU drops the pixel ratio to 1 and still shows every viewpoint's text", async ({
  page,
}) => {
  test.slow();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.goto("/?perf");
  await waitForModel(page, "orbit");

  const readout = page.locator("[data-perf]");
  await expect(readout).toContainText("dpr 1", { timeout: 45_000 });
  console.log(`perf readout under 6x throttle: ${await readout.textContent()}`);

  // The canvas really is drawn at 1x: its pixel width is the window's, not double it.
  await expect
    .poll(() => page.evaluate(() => document.querySelector("canvas")!.width / window.innerWidth), {
      timeout: 45_000,
    })
    .toBe(1);

  const cards = page.locator("#orbit ol > li");
  for (let index = 0; index < (await cards.count()); index++) {
    await showStation(page, "orbit", index);
    await expect(cards.nth(index)).toBeVisible();
    await expect(cards.nth(index)).toHaveCSS("opacity", "1");
  }
});
