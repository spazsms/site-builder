// Builds the page of the v2 exit gate with the keyboard alone, from an empty canvas page: a
// headline, an image, a spinning 3D product, and a sign-up form in a modal that a button opens.
import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { saveBadge, tabTo } from "./studio.ts";

// A 1 by 1 PNG.
export const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export async function buildGatePage(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("main", { name: "Workspace" })).toBeVisible();
  const list = page.getByRole("navigation", { name: "Pages and shapes" });
  const press = async (target: Locator, key = "Enter") => {
    await tabTo(page, target);
    await page.keyboard.press(key);
  };
  const tools = page.getByRole("toolbar", { name: "Tools" });
  const itemTools = page.getByRole("toolbar", { name: /item tools/ });
  const rectangle = async () => {
    await press(tools.getByRole("button", { name: "Rectangle" }));
    await expect(page.getByRole("toolbar", { name: /shape tools/ })).toBeVisible();
  };
  const add = async (label: string) => {
    await press(tools.getByRole("button", { name: "Add" }));
    await expect(page.getByRole("menu")).toBeVisible();
    const entries = page.getByRole("menuitem");
    const index = (await entries.allInnerTexts()).indexOf(label);
    expect(index, label).toBeGreaterThanOrEqual(0);
    // The menu moves the focus a tick after the key, so each step is waited for.
    for (let n = 0; n <= index; n++) {
      if (n > 0) await page.keyboard.press("ArrowDown");
      await expect(entries.nth(n)).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(itemTools).toBeVisible();
    // The closing menu takes the focus back to its button: the next key must come after that.
    await expect(tools.getByRole("button", { name: "Add" })).toBeFocused();
  };
  /** Chooses the file of the selected item: an upload from the media library. */
  const choose = async (name: string, mimeType: string, buffer: Buffer) => {
    await press(itemTools.getByRole("button", { name: "Choose" }));
    const library = page.getByRole("dialog", { name: "Choose a file" });
    const chooser = page.waitForEvent("filechooser");
    await press(library.getByRole("button", { name: /upload/i }).first());
    await (await chooser).setFiles({ name, mimeType, buffer });
    const stem = name.replace(/\.\w+$/, "");
    const use = library.getByRole("button", { name: new RegExp(`^Use .*${stem}`) }).first();
    await expect(use).toBeVisible({ timeout: 30_000 });
    await press(use);
    await expect(library).toHaveCount(0);
  };

  // A new shape lands in the middle of the view, so the arrows move it below the ones before.
  const below = async (shapes: number) => {
    for (let n = 0; n < shapes * 10; n++) await page.keyboard.press("ArrowDown");
  };

  // A headline.
  await rectangle();
  await add("Text");
  await press(list.getByRole("button", { name: "Your text" }));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Small enough to lose.");
  await page.keyboard.press("Escape");
  await expect(list.getByRole("button", { name: "Small enough to lose." })).toBeVisible();

  // An image and a spinning product.
  await rectangle();
  await below(1);
  await add("Image");
  await choose("photo.png", "image/png", Buffer.from(PNG, "base64"));
  await rectangle();
  await below(2);
  await add("3D");
  await choose(
    "speaker.glb",
    "model/gltf-binary",
    readFileSync(path.resolve(import.meta.dirname, "../apps/site/public/assets/speaker.glb")),
  );

  // A button that opens a modal, made on the way.
  await rectangle();
  await below(3);
  await add("Button");
  await press(itemTools.getByRole("button", { name: "Action" }));
  await tabTo(page, page.getByLabel("When clicked"));
  await page.getByLabel("When clicked").selectOption("modal");
  await press(page.getByRole("button", { name: "Connect a modal" }));
  await press(page.getByRole("button", { name: /new modal/i }));
  await page.keyboard.press("Escape");

  // The sign-up form in the modal: an email field and the button that sends it.
  await press(list.getByRole("button", { name: /Modal 1/ }));
  await rectangle();
  await add("Email field");
  await press(list.getByRole("button", { name: "Rectangle", exact: true }));
  await add("Button");
  await press(itemTools.getByRole("button", { name: "Action" }));
  await tabTo(page, page.getByLabel("When clicked"));
  await page.getByLabel("When clicked").selectOption("form");
  await page.keyboard.press("Escape");
  await expect(saveBadge(page)).toHaveText("Draft saved", { timeout: 15_000 });
}
