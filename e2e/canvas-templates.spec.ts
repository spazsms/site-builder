import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./site.ts";

// Runs on the export of the library templates only (`npm run e2e:canvas`).
test.skip(process.env.E2E_CANVAS !== "templates", "needs the templates fixture");

const PAGES = ["/", "/apart", "/sideways", "/stack", "/tiles", "/split"];

for (const width of [1280, 390]) {
  for (const path of PAGES) {
    test(`${path} at ${width} px has no accessibility violations`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`),
      ).toEqual([]);
    });
  }
}
