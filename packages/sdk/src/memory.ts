import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import type { FormSubmission } from "@site-builder/contract";
import { createProvider } from "./core";
import type { ProviderOptions, SiteStore, StoredVersion } from "./core";
import { NotFoundError, notYet } from "./errors";
import type { SiteDataProvider } from "./provider";
import { prepareUpload } from "./upload";

/** A memory store over `documents`. Every read and write is a copy, so callers cannot reach the stored state. */
export function createMemoryStore(documents: readonly unknown[]) {
  const published = new Map(
    documents.map((input) => {
      const doc = migrate(input);
      return [doc.site.id, doc];
    }),
  );
  const drafts = new Map<string, { doc: SiteDocument; version: number }>();
  const versions = new Map<string, StoredVersion[]>();
  /** Kept for tests; Phase 4 adds a way to list them. */
  const submissions: { siteId: string; formId: string; data: FormSubmission; at: string }[] = [];

  const draftOf = (siteId: string) =>
    drafts.get(siteId) ?? { doc: published.get(siteId)!, version: 1 };

  const store: SiteStore = {
    has: (siteId) => published.has(siteId),
    published: (siteId) => Promise.resolve(structuredClone(published.get(siteId)!)),
    setPublished: (siteId, doc) => {
      published.set(siteId, structuredClone(doc));
      return Promise.resolve();
    },
    draft: (siteId) => {
      const { doc, version } = draftOf(siteId);
      return Promise.resolve({ doc: structuredClone(doc), etag: String(version) });
    },
    setDraft: (siteId, doc) => {
      const version = draftOf(siteId).version + 1;
      drafts.set(siteId, { doc: structuredClone(doc), version });
      return Promise.resolve(String(version));
    },
    versions: (siteId) => Promise.resolve(structuredClone(versions.get(siteId) ?? [])),
    addVersion: (siteId, version) => {
      versions.set(siteId, [...(versions.get(siteId) ?? []), structuredClone(version)]);
      return Promise.resolve();
    },
    addSubmission: (siteId, formId, data, at) => {
      submissions.push(structuredClone({ siteId, formId, data, at }));
      return Promise.resolve();
    },
  };
  return { store, submissions };
}

/** In-memory adapter for local development and tests. Throws if any document fails `migrate()`. */
export function createMemoryProvider(
  documents: readonly unknown[],
  options: ProviderOptions = {},
): SiteDataProvider {
  const { store } = createMemoryStore(documents);
  return {
    ...createProvider(store, options),
    // shortcut: checks the file and names it but keeps no bytes, so the url resolves nowhere; use the
    // json-file adapter (or a backend) to serve uploads.
    uploadAsset: async (siteId, file) => {
      if (!store.has(siteId)) throw new NotFoundError(`Site ${siteId}`);
      const { key, kind, bytes } = prepareUpload(
        file.name,
        file.type,
        new Uint8Array(await file.arrayBuffer()),
      );
      return { kind, url: `/uploads/${key}`, bytes: bytes.length };
    },
    createUpload: notYet("createUpload"),
    completeUpload: notYet("completeUpload"),
    listAssets: notYet("listAssets"),
  };
}
