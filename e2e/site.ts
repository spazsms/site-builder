import { expect, test as base, type Page } from "@playwright/test";
import { EXPORT_DIR } from "./serve.ts";

/** The demo model's poster: an export renames its files after their asset ids. */
export const POSTER = EXPORT_DIR ? "/assets/ast_kestrel.poster.jpg" : "/assets/kestrel-poster.jpg";

// Software WebGL, so 3D renders on machines and CI runners with no graphics card.
export const WEBGL_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

/** Scrolls an orbit section to a point along its track, in stations (1.5 is halfway to the third). */
export async function scrollToStation(page: Page, sectionId: string, position: number) {
  await page.evaluate(
    ({ sectionId, position }) => {
      const track = document.getElementById(sectionId)!;
      const moves = track.querySelectorAll("ol > li").length - 1;
      const top = track.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + (position / moves) * (track.offsetHeight - window.innerHeight),
        behavior: "instant",
      });
    },
    { sectionId, position },
  );
}

/** Scrolls to a station of an orbit section and waits for the camera to settle there. */
export async function showStation(page: Page, sectionId: string, index: number) {
  await scrollToStation(page, sectionId, index);
  await page
    .locator(`#${sectionId} ol > li`)
    .nth(index)
    .and(page.locator("[data-active=true]"))
    .waitFor();
  // Damping and the card's fade both finish well within this.
  await page.waitForTimeout(1500);
}

/** Waits until the model has loaded, which removes the poster from the stage. */
export async function waitForModel(page: Page, sectionId: string) {
  // The server renders the still fallback; the stage appears once the client takes over, which a
  // scene does when its section comes near the screen.
  // One evaluate, not a locator: the section is replaced by the scene's layout as it comes near.
  await page.evaluate((id) => document.getElementById(id)!.scrollIntoView(), sectionId);
  await page.locator(`#${sectionId} > div`).waitFor({ state: "attached" });
  await page.locator(`#${sectionId}`).scrollIntoViewIfNeeded();
  await page.locator("canvas").waitFor();
  await page.locator(`#${sectionId} > div > img`).waitFor({ state: "detached" });
}

/** Makes `getContext("webgl")` fail before the page runs, as on a device with no WebGL. */
export async function disableWebgl(page: Page) {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")!
      .value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string]) {
      return args[0].startsWith("webgl") ? null : original.apply(this, args as never);
    } as HTMLCanvasElement["getContext"];
  });
}

/** Counts the pixels the shared canvas has drawn, so a blank scene cannot pass as a screenshot. */
export function drawnPixels(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        // Read inside a frame: the canvas does not keep its buffer after it is shown.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const canvas = document.querySelector("canvas")!;
            const copy = document.createElement("canvas");
            copy.width = canvas.width;
            copy.height = canvas.height;
            const context = copy.getContext("2d")!;
            context.drawImage(canvas, 0, 0);
            const { data } = context.getImageData(0, 0, copy.width, copy.height);
            let count = 0;
            for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count++;
            resolve(count);
          }),
        );
      }),
  );
}

/** Collects what the page reports as errors, to fail a test that leaves any. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

/** The kinds of Content Security Policy violation a page reports, as `directive blockedUri`. */
export async function watchCsp(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.exposeFunction("reportCspViolation", (violation: string) => seen.push(violation));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { reportCspViolation: (v: string) => void }).reportCspViolation(
        `${event.violatedDirective} ${event.blockedURI} (${event.sourceFile}:${event.lineNumber} ${event.sample})`,
      );
    });
  });
  return seen;
}

/** Set on a test that blocks something on purpose (`test.info().annotations.push(...)`). */
export const CSP_EXPECTED = "csp-violation-expected";

/**
 * `test` for the site specs. On an export (which ships a policy) a test fails if its page reports
 * any Content Security Policy violation, whatever the test was checking.
 */
export const test = base.extend<{ csp: string[] }>({
  csp: [
    async ({ page }, use, info) => {
      const seen = await watchCsp(page);
      await use(seen);
      if (!info.annotations.some((note) => note.type === CSP_EXPECTED)) {
        expect(seen, "Content Security Policy violations").toEqual([]);
      }
    },
    { auto: true },
  ],
});
