import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./site.ts";

/** Presses Tab until the focus is inside `target`, listing every element it stopped on. */
async function tabTo(page: Page, target: Locator) {
  const stops: { name: string; top: number; visible: boolean }[] = [];
  for (let press = 0; press < 150; press++) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
          name: `${element.tagName.toLowerCase()} ${(element.textContent ?? "").trim().slice(0, 30)}`,
          top: Math.round(rect.top + window.scrollY),
          // A ring is an outline or a shadow; the skip link and inputs draw one on focus.
          visible: style.outlineStyle !== "none" || style.boxShadow !== "none",
        };
      }),
    );
    if (await target.evaluate((node) => node.contains(document.activeElement))) return stops;
  }
  throw new Error(`Tab never reached the target; stops: ${stops.map((s) => s.name).join(" > ")}`);
}

test("the keyboard reaches the contact form in reading order and submits it", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  const form = page.locator("#contact-form form");
  const stops = await tabTo(page, form);
  expect(
    stops.filter((stop) => !stop.visible).map((stop) => stop.name),
    "elements that take focus with no visible focus ring",
  ).toEqual([]);
  // Focus follows the page from top to bottom (the nav above `main` is visited before the skip link).
  const tops = stops.map((stop) => stop.top);
  tops.forEach((top, index) => {
    if (index > 0) expect(top, stops[index]!.name).toBeGreaterThanOrEqual(tops[index - 1]! - 4);
  });

  // The first press of Enter on an empty form names what is missing, with the focus on it.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: /send|submit/i }).focus();
  await page.keyboard.press("Enter");
  const firstField = form.locator("input[aria-invalid=true], textarea[aria-invalid=true]").first();
  await expect(firstField).toBeFocused();

  await page.keyboard.type("Keyboard Visitor");
  await page.keyboard.press("Tab");
  await page.keyboard.type("keyboard@example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Sent without a mouse.");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  // A site built with a form backend says it was sent; one built without says it could not be.
  await expect(page.getByRole("status").or(page.getByRole("alert"))).toContainText(
    /sent|thank|could not be sent/i,
  );
});

for (const section of ["orbit", "journey"]) {
  test(`every viewpoint of #${section} is reachable with PageDown`, async ({ page }) => {
    await page.goto("/");
    // The stage appears once the section comes near the screen; before that the server's fallback
    // stands there. Scroll again once it has, as the stage is taller.
    const scrollTo = () =>
      page.evaluate(
        (id) => document.getElementById(id)!.scrollIntoView({ behavior: "instant" }),
        section,
      );
    await scrollTo();
    await page.locator(`#${section} > div`).waitFor({ state: "attached" });
    await scrollTo();
    const cards = page.locator(`#${section} ol > li`);
    const last = (await cards.count()) - 1;
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    for (let index = 1; index <= last; index++) {
      const card = cards.nth(index).and(page.locator("[data-active=true]"));
      // One press moves about 0.875 of a viewport: a card's window must be wider than that.
      for (let press = 0; press < 30 && !(await card.count()); press++) {
        await page.keyboard.press("PageDown");
        await page.waitForTimeout(600); // the browser eases each press
      }
      await expect(card, `viewpoint ${index} by PageDown`).toBeVisible();
    }
  });
}
