import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { IdSchema } from "@site-builder/contract";
import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import type { StoredAsset, Submission } from "@site-builder/contract";
import { createProvider } from "./core";
import type { LocalProvider, ProviderOptions, SiteStore, StoredVersion } from "./core";

const etagOf = (doc: SiteDocument) =>
  createHash("sha256").update(JSON.stringify(doc)).digest("hex").slice(0, 32);

/**
 * Node adapter for local development. Sites come from `documents`; in `dir` each site keeps
 * `<siteId>.draft.json`, `<siteId>.published.json` (after a publish), `<siteId>.versions.json` and
 * `<siteId>.submissions.jsonl` and `<siteId>.assets.json`; uploaded files go to `uploads.dir`. The etag is a hash of the draft, so it survives a restart.
 */
export function createJsonFileProvider(
  options: {
    dir: string;
    documents: readonly unknown[];
    /** Where uploads are written (`dir`) and the url prefix the site serves them under (`url`). */
    uploads?: { dir: string; url: string };
  } & ProviderOptions,
): LocalProvider {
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
    // Uploaded files stay: the uploads folder may be shared (the site's public folder in dev).
    async reset() {
      const kinds = [
        "draft.json",
        "published.json",
        "versions.json",
        "assets.json",
        "submissions.jsonl",
      ];
      await Promise.all(
        [...sites.keys()]
          .filter((siteId) => store.has(siteId))
          .flatMap((siteId) => kinds.map((kind) => rm(file(siteId, kind), { force: true }))),
      );
    },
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
    assets: async (siteId) =>
      // Records written before `originalBytes` existed were stored as sent.
      ((await readJson<StoredAsset[]>(file(siteId, "assets.json"))) ?? []).map((asset) => ({
        ...asset,
        originalBytes: asset.originalBytes ?? asset.bytes,
      })),
    async addAsset(siteId, asset) {
      await writeJson(file(siteId, "assets.json"), [...(await store.assets(siteId)), asset]);
    },
    async addSubmission(siteId, submission) {
      await mkdir(options.dir, { recursive: true });
      await appendFile(file(siteId, "submissions.jsonl"), JSON.stringify(submission) + "\n");
    },
    async submissions(siteId) {
      let text: string;
      try {
        text = await readFile(file(siteId, "submissions.jsonl"), "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
      return text
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Submission);
    },
  };

  const { uploads } = options;
  if (uploads) {
    store.saveFile = async (_siteId, key, bytes) => {
      await mkdir(uploads.dir, { recursive: true });
      // `key` is generated, never the client's name, so it cannot point outside `dir`.
      await writeFile(join(uploads.dir, key), bytes);
      return `${uploads.url}/${key}`;
    };
  }
  return createProvider(store, options);
}
