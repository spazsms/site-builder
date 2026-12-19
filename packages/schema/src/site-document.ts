import { z } from "zod";
import { FrameSchema, ModalSchema, type Frame } from "./canvas";
import { hexColor, id, LinkUrlSchema, MAX_PROP_TEXT, SafeUrlSchema } from "./primitives";

export {
  LINK_PATTERN,
  LinkUrlSchema,
  MAX_LINK_LENGTH,
  MAX_PROP_TEXT,
  SafeUrlSchema,
} from "./primitives";

export const CURRENT_SCHEMA_VERSION = 3;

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
  /** Set on a canvas page, whose `sections` is then empty. */
  canvas: FrameSchema.optional(),
});

export const AssetSchema = z.object({
  kind: z.enum(["model", "image", "video", "lottie", "gif", "pdf"]),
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
    modals: z.array(ModalSchema),
    assets: z.record(id, AssetSchema),
  })
  .superRefine((doc, ctx) => {
    // The server only knows the document's shape, not each block's props, so what a hostile editor
    // could do with a prop is checked here, over the whole document as the database does it: every
    // `href` is a safe link, no text is huge.
    const checkTexts = (value: unknown, at: (string | number)[]) => {
      if (typeof value === "string") {
        if (value.length > MAX_PROP_TEXT) {
          ctx.addIssue({ code: "custom", message: "Text is too long", path: at });
        }
      } else if (Array.isArray(value)) {
        value.forEach((item, i) => checkTexts(item, [...at, i]));
      } else if (value && typeof value === "object") {
        for (const [key, item] of Object.entries(value)) {
          if (
            key === "href" &&
            typeof item === "string" &&
            !LinkUrlSchema.safeParse(item).success
          ) {
            ctx.addIssue({ code: "custom", message: "Unsafe link address", path: [...at, key] });
          } else checkTexts(item, [...at, key]);
        }
      }
    };
    checkTexts(doc, []);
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
        if (sectionIds.has(section.id)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate section id ${section.id}`,
            path: ["pages", p, "sections", s, "id"],
          });
        }
        sectionIds.add(section.id);
      });
      if (page.canvas && page.sections.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "A canvas page has no sections",
          path: ["pages", p, "sections"],
        });
      }
    });

    // One set for the whole document, so an action or a slider can name its target by id alone.
    // A target that does not exist is fine: deleting it must not block saving.
    const canvasIds = new Set<string>();
    const checkId = (value: string, path: (string | number)[]) => {
      if (canvasIds.has(value)) {
        ctx.addIssue({ code: "custom", message: `Duplicate canvas id ${value}`, path });
      }
      canvasIds.add(value);
    };
    const checkFrame = (frame: Frame, at: (string | number)[], inModal: boolean) => {
      frame.shapes.forEach((shape, s) => {
        checkId(shape.id, [...at, "shapes", s, "id"]);
        shape.items.forEach((item, i) => {
          const itemAt = [...at, "shapes", s, "items", i];
          checkId(item.id, [...itemAt, "id"]);
          if (!inModal && "action" in item && item.action.type === "close") {
            ctx.addIssue({
              code: "custom",
              message: "Only an item in a modal can close it",
              path: [...itemAt, "action"],
            });
          }
        });
      });
    };
    doc.pages.forEach((page, p) => {
      if (page.canvas) checkFrame(page.canvas, ["pages", p, "canvas"], false);
    });
    doc.modals.forEach((modal, m) => {
      checkId(modal.id, ["modals", m, "id"]);
      checkFrame(modal.frame, ["modals", m, "frame"], true);
    });
  });

export type Theme = z.infer<typeof ThemeSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type Page = z.infer<typeof PageSchema>;
export type Asset = z.infer<typeof AssetSchema>;
export type SiteDocument = z.infer<typeof SiteDocumentSchema>;
