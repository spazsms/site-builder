import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { blockInspectors } from "../packages/blocks/labels.ts";
import { viewpointListOf } from "../packages/blocks/viewpoints.ts";
import { describeSchema } from "../packages/editor-kit/src/fields/describe.ts";
import type { FieldNode, Hints } from "../packages/editor-kit/src/fields/types.ts";

/** Drives the studio's inspector forms the way a person would, from a block's own field description. */

type Path = (string | number)[];
type Scope = Page | Locator;

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const TAB_LABEL = { content: "Content", scene: "Scene", style: "Style" } as const;

/** The block's schema, found by its folder (`scene.orbit` is `scene-orbit`). */
export async function blockSchema(type: string) {
  const folder = type.replace(".", "-");
  return (
    (await import(`../packages/blocks/${folder}/schema.ts`)) as { schema: import("zod").ZodType }
  ).schema;
}

export async function describeBlock(type: string) {
  return describeSchema(await blockSchema(type), blockInspectors[type]!.fields);
}

/** The viewpoint card's entry: the block's `stations.*` hints with the prefix removed, as the studio does. */
export function describeEntry(type: string) {
  const list = viewpointListOf(type)!;
  const hints = Object.fromEntries(
    Object.entries(blockInspectors[type]!.fields)
      .filter(([path]) => path.startsWith(`${list.key}.`))
      .map(([path, hint]) => [path.slice(list.key.length + 1), hint]),
  ) as Hints;
  return describeSchema(list.schema, hints);
}

/** A value that reached a text or number control, as the string a person types. */
const typed = (value: unknown) => String(value);

/** A control's id is `<useId>-<path joined by dashes>`, so the path finds it without a label. */
const control = (scope: Scope, path: Path) =>
  scope.locator(`xpath=//*[substring-after(@id,'-')='${path.join("-")}']`);

/** Presses a slider from its minimum to a value, in whole steps (10 at a time with PageUp). */
async function setSlider(
  page: Page,
  scope: Scope,
  node: FieldNode & { type: "number" },
  value: number,
) {
  const step = node.int ? 1 : ((node.max ?? 1) - (node.min ?? 0)) / 100;
  const steps = Math.round((value - (node.min ?? 0)) / step);
  const thumb = scope.getByRole("slider", { name: node.label, exact: true });
  await thumb.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < Math.floor(steps / 10); i++) await page.keyboard.press("PageUp");
  for (let i = 0; i < steps % 10; i++) await page.keyboard.press("ArrowRight");
}

export interface Assets {
  /** Demo asset id to the name of the file uploaded for it, or null when the studio cannot take it. */
  [demoId: string]: RegExp | null;
}

/** Sets one node of a form, and everything under it, to `value`. */
export async function setNode(
  page: Page,
  scope: Scope,
  node: FieldNode,
  value: unknown,
  path: Path,
  assets: Assets,
): Promise<void> {
  if (value === undefined || value === null || node.hidden) return;
  switch (node.type) {
    case "group": {
      const record = value as Record<string, unknown>;
      let tab: string | null = null;
      for (const child of node.children) {
        if (record[child.key] === undefined || child.hidden) continue;
        // Only the top-level form has tabs; a nested group shares its parent's.
        if (path.length === 0 && child.tab !== tab) {
          tab = child.tab;
          const trigger = scope.getByRole("tab", { name: new RegExp(`^${TAB_LABEL[child.tab]}`) });
          if (await trigger.count()) await trigger.click();
        }
        await setNode(page, scope, child, record[child.key], [...path, child.key], assets);
      }
      return;
    }
    case "list": {
      const items = value as unknown[];
      const noun = node.itemLabel.toLowerCase();
      // A list nested in the third plan is the third `Features` fieldset on the page.
      const occurrence = path.findLast((part) => typeof part === "number") ?? 0;
      const add = scope
        .locator(
          `xpath=//fieldset[./legend[normalize-space()=${JSON.stringify(node.label)}]]/button[normalize-space()=${JSON.stringify(`Add ${noun}`)}]`,
        )
        .nth(occurrence);
      for (let i = 0; i < items.length; i++) {
        await add.click();
        await setNode(page, scope, node.item, items[i], [...path, i], assets);
      }
      return;
    }
    case "tuple": {
      const values = value as unknown[];
      for (let i = 0; i < node.items.length; i++) {
        await setNode(page, scope, node.items[i]!, values[i], [...path, i], assets);
      }
      return;
    }
    case "boolean": {
      const toggle = control(scope, path);
      if (((await toggle.getAttribute("aria-checked")) === "true") !== value) await toggle.click();
      return;
    }
    case "enum": {
      if (node.control === "toggle") {
        await scope
          .getByRole("radiogroup", { name: node.label, exact: true })
          .getByRole("radio", { name: capitalise(typed(value)), exact: true })
          .click();
      } else {
        await control(scope, path).click();
        await page.getByRole("option", { name: capitalise(typed(value)), exact: true }).click();
      }
      return;
    }
    case "number": {
      if (node.control === "slider") await setSlider(page, scope, node, Number(value));
      else await control(scope, path).fill(typed(value));
      return;
    }
    case "text": {
      if (node.control === "asset") {
        const file = assets[typed(value)];
        if (!file) return;
        await control(scope, path).click();
        await page.getByRole("dialog").getByRole("button", { name: file }).click();
        await expect(page.getByRole("dialog")).toBeHidden();
        return;
      }
      await control(scope, path).fill(typed(value));
      return;
    }
    case "unsupported":
      throw new Error(`no control for ${node.id}`);
  }
}
