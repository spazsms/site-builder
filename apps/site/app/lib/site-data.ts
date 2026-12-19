import { liveSite, migrate } from "@site-builder/schema";
import { readFile } from "node:fs/promises";
import path from "node:path";
import demo from "../../../../templates/demo.json";

/**
 * The document the site is built from: the file at `SITE_DOCUMENT` (resolved from the working
 * directory; `npm run export` writes one), else the demo template, without its drafts: the pages
 * carry the whole document as data. Read at build time only.
 */
export async function getSite() {
  const source = process.env.SITE_DOCUMENT;
  const raw: unknown = source ? JSON.parse(await readFile(path.resolve(source), "utf8")) : demo;
  return liveSite(migrate(raw));
}
