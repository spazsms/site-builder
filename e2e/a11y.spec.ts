import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test, waitForModel } from "./site.ts";
import { readTemplate } from "./templates.ts";

// Every page of the template under test, in the modes a visitor can be in. The desktop and phone
// projects add the viewport, so each page runs in six combinations.
const paths = readTemplate(process.env.E2E_TEMPLATE ?? "demo").pages.map((page) => page.path);

// Moderate findings that still fail: contrast, and the structure a screen reader navigates by.
const MODERATE_RULES = ["color-contrast", "heading-order", "page-has-heading-one", "region"];

const modes = {
  default: { reducedMotion: "no-preference" as const, noWebgl: false },
  "reduced motion": { reducedMotion: "reduce" as const, noWebgl: false },
  "no WebGL": { reducedMotion: "no-preference" as const, noWebgl: true },
};

for (const [mode, { reducedMotion, noWebgl }] of Object.entries(modes)) {
  test.describe(mode, () => {
    test.use({ reducedMotion });
    for (const path of paths) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        if (noWebgl) {
          await page.addInitScript(() => {
            const original = Object.getOwnPropertyDescriptor(
              HTMLCanvasElement.prototype,
              "getContext",
            )!.value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
            HTMLCanvasElement.prototype.getContext = function (
              this: HTMLCanvasElement,
              ...args: [string]
            ) {
              return args[0].startsWith("webgl") ? null : original.apply(this, args as never);
            } as HTMLCanvasElement["getContext"];
          });
        }
        await page.goto(path);
        // With the scene running, check the page as a visitor sees it once the models are in.
        if (mode === "default" && (await page.locator("#orbit").count())) {
          for (const id of ["orbit", "journey", "reveal"]) await waitForModel(page, id);
        }
        const { violations } = await new AxeBuilder({ page }).analyze();
        const failing = violations.filter(
          ({ id, impact }) =>
            impact === "serious" || impact === "critical" || MODERATE_RULES.includes(id),
        );
        expect(
          failing.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(", ")}`),
        ).toEqual([]);
      });
    }
  });
}
