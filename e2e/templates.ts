// What the gate scripts (`npm run e2e:export`, `lhci`, `size`) need to publish and export a template.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { runnerImport } from "vite";

const root = path.resolve(import.meta.dirname, "..");
/** The backends hold one site, `site_blank`, so every template is published under that id. */
export const SITE = "site_blank";

interface TemplateDocument {
  site: object;
  pages: { path: string; sections: { props: Record<string, unknown> }[] }[];
  assets: Record<string, { license?: string }>;
}

/**
 * The starter templates the gates measure: every `templates/<id>.json` except the empty `blank`.
 * Step 12 replaces this with `listTemplates()`, so a template added in section D joins the gates.
 */
export function templateIds(): string[] {
  return readdirSync(path.join(root, "templates"))
    .filter((file) => /^[\w-]+\.json$/.test(file) && !file.endsWith(".meta.json"))
    .map((file) => file.slice(0, -".json".length))
    .filter((id) => id !== "blank")
    .sort();
}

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
