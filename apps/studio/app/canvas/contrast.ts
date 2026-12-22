import { inkOn, luminance } from "@site-builder/canvas";
import type { Item, Shape, SiteDocument } from "@site-builder/schema";

type Text = Extract<Item, { type: "text" }>;

/** WCAG 2: the ratio of the lighter colour's luminance to the darker's, each with 0.05 added. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Large text needs less: 24 px or more, or a title of 19 px or more (titles are drawn bold). */
export const isLarge = (item: Pick<Text, "size" | "role">) =>
  item.size >= 24 || (item.role === "title" && item.size >= 19);

/** The colour a text is drawn in: its own, else the shape's ink on its fill, else the site's ink. */
export function textColour(item: Text, shape: Shape, theme: SiteDocument["theme"]): string {
  if (item.color) return item.color;
  return shape.fill && shape.fill !== "match" ? inkOn(shape.fill) : theme.colors.ink;
}

/** The colour behind a text: the shape's fill, else the page. A tint of the swatch (`match`) is not known here. */
function backdrop(shape: Shape, theme: SiteDocument["theme"]): string | null {
  if (shape.fill === "match") return null;
  return shape.fill ?? theme.colors.bg;
}

export interface Contrast {
  ratio: number;
  /** 4.5, or 3 for large text. */
  needed: number;
}

/** The contrast of a text on what is behind it when it falls short of WCAG AA, else null. */
export function lowContrast(
  item: Text,
  shape: Shape,
  theme: SiteDocument["theme"],
): Contrast | null {
  const behind = backdrop(shape, theme);
  if (!behind) return null;
  const ratio = contrastRatio(textColour(item, shape, theme), behind);
  const needed = isLarge(item) ? 3 : 4.5;
  return ratio < needed ? { ratio, needed } : null;
}

/** The sentence under the bar, in words for a person. */
export const contrastMessage = ({ ratio, needed }: Contrast) =>
  `Low contrast: ${ratio.toFixed(1)}:1. This text needs ${needed}:1 to be easy to read.`;
