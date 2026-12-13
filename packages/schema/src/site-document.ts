import { z } from "zod";

export const CURRENT_SCHEMA_VERSION = 2;

const id = z.string().min(1).max(100);
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Expected a hex colour like #ff4a3d");
// Only http(s) or root-relative URLs, so a document can never smuggle in javascript: or data: URLs.
export const SafeUrlSchema = z
  .string()
  .regex(/^(https?:\/\/|\/(?!\/))/, "Expected an http(s) or root-relative URL");

/** What a link may start with: http(s), mail, phone or a path on the site (not `//host`). */
export const LINK_PATTERN = /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/;
export const MAX_LINK_LENGTH = 2048;
/** The longest text a block prop may hold; the longest limit any block sets is 3600. */
export const MAX_PROP_TEXT = 10_000;

/** A link address: never `javascript:`, `data:` or any scheme not listed above. */
export const LinkUrlSchema = z
  .string()
  .max(MAX_LINK_LENGTH)
  .regex(LINK_PATTERN, "Expected an http(s), mailto or tel link, or a path such as /specs");

export const ThemeSchema = z.object({
  colors: z.object({ bg: hexColor, ink: hexColor, accent: hexColor }),
  fonts: z.object({ heading: z.string().min(1), body: z.string().min(1) }),
  radius: z.number().min(0).max(64),
  motion: z.enum(["off", "subtle", "full"]),
});

/** A section is a registered block `type` plus its `props`; each block validates its own props. */
export const SectionSchema = z.object({
  id,
  type: z.string().regex(/^[a-z]+(\.[a-z-]+)+$/, "Expected a block type like scene.orbit"),
  props: z.record(z.string(), z.unknown()),
});

export const PageSchema = z.object({
  id,
  path: z.string().regex(/^\/([a-z0-9-]+(\/[a-z0-9-]+)*)?$/, "Expected a path like / or /specs"),
  seo: z.object({ title: z.string().min(1).max(70), description: z.string().max(160) }),
  sections: z.array(SectionSchema),
});

export const AssetSchema = z.object({
  kind: z.enum(["model", "image", "video", "lottie"]),
  url: SafeUrlSchema,
  poster: SafeUrlSchema.optional(),
  /** Size of the stored file. The size as uploaded is `originalBytes`; the two differ when the asset pipeline compressed it. */
  bytes: z.number().int().nonnegative(),
  originalBytes: z.number().int().nonnegative(),
  license: z.string().optional(),
});

export const SiteDocumentSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    site: z.object({ id, workspaceId: id, name: z.string().min(1), locale: z.string().min(2) }),
    theme: ThemeSchema,
    pages: z.array(PageSchema).min(1),
    assets: z.record(id, AssetSchema),
  })
  .superRefine((doc, ctx) => {
    // The server only knows the document's shape, not each block's props, so what a hostile editor
    // could do with a prop is checked here: every `href` is a safe link, no text is huge.
    const checkProps = (value: unknown, at: (string | number)[]) => {
      if (typeof value === "string") {
        if (value.length > MAX_PROP_TEXT) {
          ctx.addIssue({ code: "custom", message: "Text is too long", path: at });
        }
      } else if (Array.isArray(value)) {
        value.forEach((item, i) => checkProps(item, [...at, i]));
      } else if (value && typeof value === "object") {
        for (const [key, item] of Object.entries(value)) {
          if (
            key === "href" &&
            typeof item === "string" &&
            !LinkUrlSchema.safeParse(item).success
          ) {
            ctx.addIssue({ code: "custom", message: "Unsafe link address", path: [...at, key] });
          } else checkProps(item, [...at, key]);
        }
      }
    };
    const paths = new Set<string>();
    const sectionIds = new Set<string>();
    doc.pages.forEach((page, p) => {
      if (paths.has(page.path)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate page path ${page.path}`,
          path: ["pages", p, "path"],
        });
      }
      paths.add(page.path);
      page.sections.forEach((section, s) => {
        checkProps(section.props, ["pages", p, "sections", s, "props"]);
        if (sectionIds.has(section.id)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate section id ${section.id}`,
            path: ["pages", p, "sections", s, "id"],
          });
        }
        sectionIds.add(section.id);
      });
    });
  });

export type Theme = z.infer<typeof ThemeSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type Page = z.infer<typeof PageSchema>;
export type Asset = z.infer<typeof AssetSchema>;
export type SiteDocument = z.infer<typeof SiteDocumentSchema>;
