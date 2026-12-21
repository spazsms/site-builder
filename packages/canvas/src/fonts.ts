import type { Frame, Page, SiteDocument } from "@site-builder/schema";

/**
 * The font names a canvas page draws with, for the preload links: the theme's fonts that its text
 * falls back on, and the font of every text item that names its own. Titles and subtitles use the
 * heading font, body text and buttons the body font.
 */
export function canvasFonts(doc: SiteDocument, page: Page): string[] {
  const frame: Frame | undefined = page.canvas;
  if (!frame) return [];
  const fonts = new Set<string>();
  for (const shape of frame.shapes) {
    for (const item of shape.items) {
      if (item.type === "text") {
        fonts.add(
          item.font ?? (item.role === "body" ? doc.theme.fonts.body : doc.theme.fonts.heading),
        );
      } else if (item.type === "button") fonts.add(doc.theme.fonts.body);
    }
  }
  return [...fonts];
}
