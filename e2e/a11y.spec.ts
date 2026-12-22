import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { disableWebgl, test, waitForModel } from "./site.ts";
import { readTemplate } from "./templates.ts";

// Every page of the template under test, in the modes a visitor can be in. The desktop and phone
// projects add the viewport, so each page runs in six combinations.
const pages = readTemplate(process.env.E2E_TEMPLATE ?? "demo").pages;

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
    for (const { path, sections } of pages) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        if (noWebgl) await disableWebgl(page);
        await page.goto(path);
        // With the scene running, check the page as a visitor sees it once the models are in.
        if (mode === "default") {
          for (const { id, type } of sections) {
            if (type.startsWith("scene.")) await waitForModel(page, id);
          }
        }
        // A word of a split-text heading that is fading in has an opacity between 0 and 1, which
        // axe reads as low contrast. The animation's code loads after the page (so wait for the
        // network first), hides the words, then shows them. Wait until every word in view is fully
        // shown (words below the fold stay hidden until scrolled to). A heading only partly in view
        // may never start, so give up after a few seconds and let axe judge what is there.
        await page.waitForLoadState("networkidle");
        await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll("[data-word]")].every((word) => {
                const { top, bottom } = word.getBoundingClientRect();
                const inView = bottom > 0 && top < window.innerHeight;
                return !inView || getComputedStyle(word).opacity === "1";
              }),
            undefined,
            { timeout: 4000 },
          )
          .catch(() => undefined);
        // A card or a theme colour that is still changing reads as low contrast too. A marquee never
        // ends, so only the animations that do are waited for.
        await page.waitForFunction(() =>
          document
            .getAnimations()
            .every(
              (animation) =>
                animation.playState !== "running" ||
                animation.effect?.getTiming().iterations === Infinity,
            ),
        );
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
