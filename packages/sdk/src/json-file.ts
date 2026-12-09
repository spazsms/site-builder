import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { IdSchema } from "@site-builder/contract";
import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { createProvider } from "./core";
import type { ProviderOptions, SiteStore, StoredVersion } from "./core";
import { NotFoundError, UploadError, notYet } from "./errors";
import type { SiteDataProvider } from "./provider";
import { prepareUpload } from "./upload";

const etagOf = (doc: SiteDocument) =>
  createHash("sha256").update(JSON.stringify(doc)).digest("hex").slice(0, 32);

/**
 * Node adapter for local development. Sites come from `documents`; in `dir` each site keeps
 * `<siteId>.draft.json`, `<siteId>.published.json` (after a publish), `<siteId>.versions.json` and
 * `<siteId>.submissions.jsonl`. The etag is a hash of the draft, so it survives a restart.
 */
export function createJsonFileProvider(
  options: {
    dir: string;
    documents: readonly unknown[];
    /** Where uploads are written (`dir`) and the url prefix the site serves them under (`url`). */
    uploads?: { dir: string; url: string };
  } & ProviderOptions,
): SiteDataProvider {
  const sites = new Map(
    options.documents.map((input) => {
      const doc = migrate(input);
      return [doc.site.id, doc];
    }),
  );
  // `has` admits only known sites with safe ids, so a site id is safe in a file name.
  const file = (siteId: string, kind: string) => join(options.dir, `${siteId}.${kind}`);

  async function readJson<T>(path: string): Promise<T | undefined> {
    try {
      return JSON.parse(await readFile(path, "utf8")) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
  async function writeJson(path: string, value: unknown) {
    await mkdir(options.dir, { recursive: true });
    await writeFile(`${path}.tmp`, JSON.stringify(value, null, 2) + "\n");
    await rename(`${path}.tmp`, path);
  }

  const published = async (siteId: string) => {
    const saved = await readJson(file(siteId, "published.json"));
    return saved === undefined ? structuredClone(sites.get(siteId)!) : migrate(saved);
  };
  const versions = async (siteId: string) =>
    ((await readJson<StoredVersion[]>(file(siteId, "versions.json"))) ?? []).map((v) => ({
      ...v,
      doc: migrate(v.doc),
    }));

  const store: SiteStore = {
    has: (siteId) => sites.has(siteId) && IdSchema.safeParse(siteId).success,
    published,
    setPublished: (siteId, doc) => writeJson(file(siteId, "published.json"), doc),
    async draft(siteId) {
      const saved = await readJson(file(siteId, "draft.json"));
      const doc = saved === undefined ? await published(siteId) : migrate(saved);
      return { doc, etag: etagOf(doc) };
    },
    async setDraft(siteId, doc) {
      await writeJson(file(siteId, "draft.json"), doc);
      return etagOf(doc);
    },
    versions,
    async addVersion(siteId, version) {
      await writeJson(file(siteId, "versions.json"), [...(await versions(siteId)), version]);
    },
    async addSubmission(siteId, formId, data, at) {
      await mkdir(options.dir, { recursive: true });
      await appendFile(
        file(siteId, "submissions.jsonl"),
        JSON.stringify({ formId, data, at }) + "\n",
      );
    },
  };

  return {
    ...createProvider(store, options),
    async uploadAsset(siteId, upload) {
      if (!store.has(siteId)) throw new NotFoundError(`Site ${siteId}`);
      const { uploads } = options;
      if (!uploads) throw new UploadError(501, "Uploads are not configured.");
      const bytes = new Uint8Array(await upload.arrayBuffer());
      const prepared = prepareUpload(upload.name, upload.type, bytes);
      const { key, kind } = prepared;
      await mkdir(uploads.dir, { recursive: true });
      // `key` is generated, never the client's name, so it cannot point outside `dir`.
      await writeFile(join(uploads.dir, key), prepared.bytes);
      return { kind, url: `${uploads.url}/${key}`, bytes: prepared.bytes.length };
    },
    createUpload: notYet("createUpload"),
    completeUpload: notYet("completeUpload"),
    listAssets: notYet("listAssets"),
  };
}
