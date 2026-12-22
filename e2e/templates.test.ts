import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { blocks } from "@site-builder/blocks";
import { CURRENT_SCHEMA_VERSION, migrate, SiteDocumentSchema } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import { publicFile } from "./load-template.ts";
import { listTemplates, readTemplate } from "./templates.ts";

const templatesDir = path.resolve(import.meta.dirname, "../templates");
/** `normalizeModel` scales every model to this diagonal, so its half is the reach of a target. */
const MODEL_RADIUS = 2;

const schemas = new Map(blocks.map((block) => [block.type, block.schema]));
const templates = listTemplates();

/** Every value under the key `assetId`, however deep. */
function assetIdsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(assetIdsIn);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) =>
    key === "assetId" && typeof item === "string" ? [item] : assetIdsIn(item),
  );
}

it("lists blank and the demo, each with a description", () => {
  expect(templates.map(({ id }) => id)).toEqual(expect.arrayContaining(["blank", "demo"]));
  for (const { meta } of templates) expect(meta.description.length).toBeGreaterThan(20);
});

describe.each(templates)("template $id", ({ id, meta }) => {
  const raw: unknown = JSON.parse(readFileSync(path.join(templatesDir, `${id}.json`), "utf8"));
  const doc = readTemplate(id);
  const sections = doc.pages.flatMap((page) => page.sections);

  it("is at the current schema version and validates", () => {
    expect((raw as { schemaVersion: number }).schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(() => SiteDocumentSchema.parse(migrate(raw))).not.toThrow();
  });

  it("has unique page, section and asset ids, and unique paths", () => {
    const unique = (list: string[]) => expect(new Set(list).size).toBe(list.length);
    unique(doc.pages.map((page) => page.path));
    unique(sections.map((section) => section.id));
    unique(Object.keys(doc.assets));
  });

  it("gives every section props its block accepts", () => {
    for (const { id: sectionId, type, props } of sections) {
      const schema = schemas.get(type);
      expect(schema, `${sectionId}: no block ${type}`).toBeDefined();
      const result = schema!.safeParse(props);
      expect(result.error?.issues, sectionId).toBeUndefined();
    }
  });

  it("has every asset file, with its recorded size and a licence, and uses every asset it names", () => {
    for (const [assetId, asset] of Object.entries(doc.assets)) {
      for (const url of [asset.url, asset.poster].filter((u): u is string => !!u)) {
        expect(existsSync(publicFile(url)), `${assetId}: ${url} is not in apps/site/public`).toBe(
          true,
        );
      }
      // `bytes` is the stored file; the original is the size before the pipeline.
      expect(statSync(publicFile(asset.url)).size, `${assetId} bytes`).toBe(asset.bytes);
      expect(asset.license?.trim(), `${assetId} has no license`).toBeTruthy();
    }
    const { pages, modals } = SiteDocumentSchema.parse(raw);
    const frames = [...pages.map((page) => page.canvas), ...modals.map((modal) => modal.frame)];
    for (const assetId of assetIdsIn([sections.map((section) => section.props), frames])) {
      expect(doc.assets, `the document names asset ${assetId}`).toHaveProperty(assetId);
    }
  });

  it("keeps every viewpoint inside its scene's bounds", () => {
    for (const { id: sectionId, type, props } of sections) {
      if (type === "scene.orbit") {
        const stations = (props.stations ?? []) as { target: number[]; radius: number }[];
        for (const { target, radius } of stations) {
          // The camera looks at a point on the model and stays outside it.
          expect(
            Math.hypot(...(target as [number, number, number])),
            sectionId,
          ).toBeLessThanOrEqual(MODEL_RADIUS);
          expect(radius, sectionId).toBeGreaterThan(MODEL_RADIUS);
        }
      }
      if (type === "scene.journey") {
        const { route = [], milestones = [] } = props as {
          route?: number[][];
          milestones?: { at: number }[];
        };
        expect(route.length, sectionId).toBeGreaterThanOrEqual(2);
        // Milestones sit on the route (0 to 1), in order.
        milestones.forEach(({ at }, i) => {
          expect(at, sectionId).toBeGreaterThanOrEqual(0);
          expect(at, sectionId).toBeLessThanOrEqual(1);
          if (i > 0) expect(at, sectionId).toBeGreaterThan(milestones[i - 1]!.at);
        });
      }
    }
  });

  it("uses the scroll mode its meta names, and has its thumbnail", () => {
    if (meta.scroll === "canvas") expect(doc.pages.some((page) => "canvas" in page)).toBe(true);
    else if (meta.scroll !== "none")
      expect(sections.map((s) => s.type)).toContain(`scene.${meta.scroll}`);
    else expect(sections.some((s) => s.type.startsWith("scene."))).toBe(false);
    if (meta.thumbnail) expect(existsSync(path.join(templatesDir, meta.thumbnail))).toBe(true);
  });
});
