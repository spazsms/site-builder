import type { Page } from "@playwright/test";

// Software WebGL, so 3D renders on machines and CI runners with no graphics card.
export const WEBGL_ARGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

/** Scrolls to a station of an orbit section and waits for the camera to settle there. */
export async function showStation(page: Page, sectionId: string, index: number) {
  await page.evaluate(
    ({ sectionId, index }) => {
      const track = document.getElementById(sectionId)!;
      const moves = track.querySelectorAll("ol > li").length - 1;
      const top = track.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: top + (index / moves) * (track.offsetHeight - window.innerHeight),
        behavior: "instant",
      });
    },
    { sectionId, index },
  );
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
  // The server renders the still fallback; the stage appears once the client takes over.
  const stage = page.locator(`#${sectionId} > div`);
  await stage.waitFor({ state: "attached" });
  await page.locator(`#${sectionId}`).scrollIntoViewIfNeeded();
  await page.locator("canvas").waitFor();
  await page.locator(`#${sectionId} > div > img`).waitFor({ state: "detached" });
}
