import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { createMemoryProvider } from "./memory";
import { parseDraft } from "./parse-draft";
import { UploadError } from "./errors";
import { prepareUpload } from "./upload";
import { ConflictError, NotFoundError } from "./errors";
import type { SiteDataProvider } from "./provider";

const etagOf = (doc: SiteDocument) =>
  createHash("sha256").update(JSON.stringify(doc)).digest("hex").slice(0, 32);

/**
 * Node adapter for local development: published sites come from `documents`, drafts live in
 * `<dir>/<siteId>.draft.json`. The etag is a hash of the draft, so it survives a restart.
 */
export function createJsonFileProvider(options: {
  dir: string;
  documents: readonly unknown[];
  /** Where uploads are written (`dir`) and the url prefix the site serves them under (`url`). */
  uploads?: { dir: string; url: string };
}): SiteDataProvider {
  const base = createMemoryProvider(options.documents);
  // Saves run one at a time, so two requests cannot both pass the etag check.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

  async function read(siteId: string) {
    // Resolves only for a known site, which also keeps `siteId` out of the file path otherwise.
    const published = await base.getPublishedSite(siteId);
    if (!/^[A-Za-z0-9_-]+$/.test(siteId)) throw new NotFoundError(`Site ${siteId}`);
    const file = join(options.dir, `${siteId}.draft.json`);
    let doc = published;
    try {
      doc = migrate(JSON.parse(await readFile(file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return { doc, etag: etagOf(doc), file };
  }

  return {
    ...base,
    async getDraft(siteId) {
      const { doc, etag } = await read(siteId);
      return { doc, etag };
    },
    async uploadAsset(siteId, file) {
      await base.getPublishedSite(siteId);
      const { uploads } = options;
      if (!uploads) throw new UploadError(501, "Uploads are not configured.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const prepared = prepareUpload(file.name, file.type, bytes);
      const { key, kind } = prepared;
      await mkdir(uploads.dir, { recursive: true });
      // `key` is generated, never the client's name, so it cannot point outside `dir`.
      await writeFile(join(uploads.dir, key), prepared.bytes);
      return { kind, url: `${uploads.url}/${key}`, bytes: prepared.bytes.length };
    },
    saveDraft: (siteId, doc, etag) =>
      serial(async () => {
        const current = await read(siteId);
        if (etag !== current.etag) throw new ConflictError(siteId);
        const next = parseDraft(siteId, doc);
        await mkdir(options.dir, { recursive: true });
        const temp = `${current.file}.tmp`;
        await writeFile(temp, JSON.stringify(next, null, 2) + "\n");
        await rename(temp, current.file);
        return { etag: etagOf(next) };
      }),
  };
}
