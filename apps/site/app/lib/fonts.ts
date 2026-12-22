import { canvasFonts } from "@site-builder/canvas";
import type { Page, SiteDocument } from "@site-builder/schema";
import caveatUrl from "@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2?url";
import frauncesUrl from "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url";
import funnelUrl from "@fontsource-variable/funnel-display/files/funnel-display-latin-wght-normal.woff2?url";
import geistUrl from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import interUrl from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import jetbrainsUrl from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url";
import manropeUrl from "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url";
import unboundedUrl from "@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url";

// The self-hosted fonts (see packages/canvas/src/fonts.css). A preload is fetched whether or not the page uses the
// font, so a page preloads only the fonts it draws with.
const FONT_FILES: Record<string, string> = {
  Inter: interUrl,
  Manrope: manropeUrl,
  Geist: geistUrl,
  Unbounded: unboundedUrl,
  "Funnel Display": funnelUrl,
  Fraunces: frauncesUrl,
  Caveat: caveatUrl,
  "JetBrains Mono": jetbrainsUrl,
};

/** The font files `page` draws with: a canvas page's own fonts, else the theme's two. */
export function fontPreloads(doc: SiteDocument, page: Page): string[] {
  const names = page.canvas
    ? canvasFonts(doc, page)
    : [doc.theme.fonts.heading, doc.theme.fonts.body];
  return [...new Set(names)].flatMap((name) =>
    Object.hasOwn(FONT_FILES, name) ? [FONT_FILES[name]!] : [],
  );
}
