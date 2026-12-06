import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { waitForModel } from "./site.ts";

for (const path of ["/", "/specs", "/contact"]) {
  test(`${path} has no serious or critical accessibility violations`, async ({ page }) => {
    await page.goto(path);
    if (path === "/") {
      await waitForModel(page, "orbit");
      await waitForModel(page, "journey");
      await waitForModel(page, "reveal");
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    );
    expect(
      serious.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`),
    ).toEqual([]);
  });
}
