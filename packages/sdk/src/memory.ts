import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import type { FormSubmission, StoredAsset } from "@site-builder/contract";
import { createProvider } from "./core";
import type { LocalProvider, ProviderOptions, SiteStore, StoredVersion } from "./core";

/** A memory store over `documents`. Every read and write is a copy, so callers cannot reach the stored state. */
export function createMemoryStore(documents: readonly unknown[]) {
  const seeds = documents.map((input) => migrate(input));
  const published = new Map<string, SiteDocument>();
  const drafts = new Map<string, { doc: SiteDocument; version: number }>();
  const versions = new Map<string, StoredVersion[]>();
  const assets = new Map<string, StoredAsset[]>();
  /** Kept for tests; Phase 4 adds a way to list them. */
  const submissions: { siteId: string; formId: string; data: FormSubmission; at: string }[] = [];

  const reset = () => {
    published.clear();
    for (const doc of seeds) published.set(doc.site.id, structuredClone(doc));
    drafts.clear();
    versions.clear();
    assets.clear();
    submissions.length = 0;
    return Promise.resolve();
  };
  void reset();

  const draftOf = (siteId: string) =>
    drafts.get(siteId) ?? { doc: published.get(siteId)!, version: 1 };

  const store: SiteStore = {
    reset,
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
    assets: (siteId) => Promise.resolve(structuredClone(assets.get(siteId) ?? [])),
    addAsset: (siteId, asset) => {
      assets.set(siteId, [...(assets.get(siteId) ?? []), structuredClone(asset)]);
      return Promise.resolve();
    },
    // shortcut: keeps no bytes, so the url resolves nowhere; use the json-file adapter (or a backend)
    // to serve uploads.
    saveFile: (_siteId, key) => Promise.resolve(`/uploads/${key}`),
  };
  return { store, submissions };
}

/** In-memory adapter for local development and tests. Throws if any document fails `migrate()`. */
export function createMemoryProvider(
  documents: readonly unknown[],
  options: ProviderOptions = {},
): LocalProvider {
  return createProvider(createMemoryStore(documents).store, {
    uploadTarget: "memory:uploads",
    ...options,
  });
}
