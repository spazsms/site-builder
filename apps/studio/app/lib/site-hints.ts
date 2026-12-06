import type { Hints } from "@site-builder/editor-kit";
import { PageSchema, SiteDocumentSchema, ThemeSchema } from "@site-builder/schema";

/** The theme form: schema from the document, names and controls from here. */
export const themeSchema = ThemeSchema;
export const themeHints: Hints = {
  colors: { label: "Colours", order: 1 },
  "colors.bg": { label: "Background", control: "colour" },
  "colors.ink": { label: "Text", control: "colour" },
  "colors.accent": { label: "Accent", control: "colour", help: "Buttons, highlights and links." },
  fonts: { label: "Fonts", order: 2 },
  "fonts.heading": { label: "Headings", help: "A font name, such as Inter." },
  "fonts.body": { label: "Body text", help: "A font name, such as Inter." },
  radius: { label: "Corner radius (px)", control: "slider", order: 3 },
  motion: {
    label: "Motion level",
    order: 4,
    help: "Off shows still fallbacks; subtle and full set how much the page animates.",
  },
};

/** The page's search and sharing fields. */
export const seoSchema = PageSchema.shape.seo;
export const seoHints: Hints = {
  title: {
    label: "Page title",
    help: "Shown in the browser tab and search results (70 characters).",
  },
  description: {
    label: "Description",
    help: "A short summary for search results (160 characters).",
  },
};

/** The site's name, shown in the top bar and the preview tab. */
export const siteSchema = SiteDocumentSchema.shape.site.pick({ name: true });
export const siteHints: Hints = {
  name: { label: "Site name", help: "Shown in the studio's top bar and the preview's title." },
};
