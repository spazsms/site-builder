// What the gate scripts (`npm run e2e:export`, `lhci`, `size`) need to publish and export a template.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { runnerImport } from "vite";
import { z } from "zod";
import { imageItem, shape, textItem } from "../packages/schema/testing/canvas.ts";

const root = path.resolve(import.meta.dirname, "..");
/** The backends hold one site, `site_blank`, so every template is published under that id. */
export const SITE = "site_blank";

interface TemplateAsset {
  kind: string;
  url: string;
  poster?: string;
  bytes: number;
  originalBytes: number;
  license?: string;
}
interface TemplateDocument {
  site: { id: string; workspaceId: string; name: string; locale: string };
  pages: {
    path: string;
    sections: { id: string; type: string; props: Record<string, unknown> }[];
  }[];
  assets: Record<string, TemplateAsset>;
}

/** `templates/<id>.meta.json`: what a template picker or the docs show about a starter. */
export const TemplateMetaSchema = z.object({
  name: z.string().min(1).max(40),
  description: z.string().min(1).max(160),
  /** What the template is built on: a scroll mode, a canvas page, or `none` for the empty starter. */
  scroll: z.enum(["orbit", "journey", "reveal", "canvas", "none"]),
  /** A WebP in `templates/` (written by `npm run thumbnails`), or null while the template has no page to show. */
  thumbnail: z
    .string()
    .regex(/^[\w-]+\.webp$/)
    .nullable(),
});
export type TemplateMeta = z.infer<typeof TemplateMetaSchema>;

const TEMPLATES_DIR = path.join(root, "templates");

/**
 * Every template: `templates/<id>.json` with its `templates/<id>.meta.json`, sorted by id. Throws
 * when one half is missing, so a template cannot join the repo without its description.
 */
export function listTemplates(): { id: string; meta: TemplateMeta }[] {
  const files = readdirSync(TEMPLATES_DIR);
  const ids = files
    .filter((file) => /^[\w-]+\.json$/.test(file) && !file.endsWith(".meta.json"))
    .map((file) => file.slice(0, -".json".length))
    .sort();
  const metas = files.filter((file) => file.endsWith(".meta.json"));
  for (const file of metas) {
    if (!ids.includes(file.slice(0, -".meta.json".length))) {
      throw new Error(`templates/${file} has no template document`);
    }
  }
  return ids.map((id) => {
    const file = path.join(TEMPLATES_DIR, `${id}.meta.json`);
    if (!existsSync(file)) throw new Error(`templates/${id}.json has no ${id}.meta.json`);
    return { id, meta: TemplateMetaSchema.parse(JSON.parse(readFileSync(file, "utf8"))) };
  });
}

/** The starters the gates measure: every template with a scroll mode (not the empty `blank`). */
export const templateIds = () =>
  listTemplates()
    .filter(({ meta }) => meta.scroll !== "none")
    .map(({ id }) => id);

export function readTemplate(id: string): TemplateDocument {
  const template = JSON.parse(
    readFileSync(path.join(root, "templates", `${id}.json`), "utf8"),
  ) as TemplateDocument;
  return { ...template, site: { ...template.site, id: SITE } };
}

/**
 * Publishes a template on the json-file backend, in a data folder of its own (replaced).
 * `change` may rewrite the document first (the hostile export does).
 */
export async function publishJsonFile(
  id: string,
  dataDir: string,
  change: <T extends TemplateDocument>(doc: T) => T = (doc) => doc,
) {
  rmSync(dataDir, { recursive: true, force: true });
  const { module } = await runnerImport<typeof import("@site-builder/sdk/node")>(
    "@site-builder/sdk/node",
    { configFile: false, logLevel: "error" },
  );
  const blank = JSON.parse(readFileSync(path.join(root, "templates/blank.json"), "utf8")) as object;
  const provider = module.createJsonFileProvider({ dir: dataDir, documents: [blank] });
  const { etag } = await provider.getDraft(SITE);
  await provider.saveDraft(
    SITE,
    change(readTemplate(id)) as Parameters<typeof provider.saveDraft>[1],
    etag,
  );
  await provider.publish(SITE, "e2e export");
}

/** Text of a draft shape, which no exported file may hold (see `withDraft`). */
export const DRAFT_TEXT = "SECRET-DRAFT";
export const DRAFT_ASSET = "ast_secret_draft";

/** The document with a shape and an image that the studio keeps beside a modal, as a draft. */
export function withDraft<T extends TemplateDocument>(doc: T): T {
  const items = [textItem("draft_text", DRAFT_TEXT), imageItem("draft_image", DRAFT_ASSET)];
  const shapes = [shape("draft", items, { name: DRAFT_TEXT, x: 2000 })];
  const file = { kind: "image", url: "/assets/parallax-far.svg", bytes: 1, originalBytes: 1 };
  return {
    ...doc,
    modals: [{ id: "modal", name: "Modal", frame: { w: 480, h: 360, shapes } }],
    assets: { ...doc.assets, [DRAFT_ASSET]: file },
  };
}

/** Runs a command at the repo root with the shell's output; returns its exit status. */
export const run = (command: string, args: string[], env: Record<string, string> = {}) =>
  spawnSync(command, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } })
    .status ?? 1;

/** `npm run export` of the published site to `out`. */
export const exportPublished = (adapter: string, out: string, dataDir?: string) =>
  run("npm", [
    "run",
    "export",
    "--",
    `--adapter=${adapter}`,
    `--site=${SITE}`,
    `--out=${out}`,
    ...(dataDir ? [`--data=${dataDir}`] : []),
  ]);
