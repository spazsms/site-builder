import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { ConflictError, NotFoundError, notYet } from "./errors";
import { parseDraft } from "./parse-draft";
import type { SiteDataProvider } from "./provider";
import { prepareUpload } from "./upload";

/** In-memory adapter for local development and tests. Throws if any document fails `migrate()`. */
export function createMemoryProvider(documents: readonly unknown[]): SiteDataProvider {
  const sites = new Map(
    documents.map((input) => {
      const doc = migrate(input);
      return [doc.site.id, doc];
    }),
  );
  const drafts = new Map<string, { doc: SiteDocument; version: number }>();

  const find = (siteId: string) => {
    const doc = sites.get(siteId);
    if (!doc) throw new NotFoundError(`Site ${siteId}`);
    return doc;
  };
  const draftOf = (siteId: string) =>
    drafts.get(siteId) ?? { doc: structuredClone(find(siteId)), version: 1 };

  // Every result is a copy, so a caller that edits it cannot change what the next read returns.
  return {
    getPublishedSite: (siteId) => Promise.resolve().then(() => structuredClone(find(siteId))),
    getDraft: (siteId) =>
      Promise.resolve().then(() => {
        const { doc, version } = draftOf(siteId);
        return { doc: structuredClone(doc), etag: String(version) };
      }),
    saveDraft: (siteId, doc, etag) =>
      Promise.resolve().then(() => {
        const current = draftOf(siteId);
        if (etag !== String(current.version)) throw new ConflictError(siteId);
        const next = { doc: parseDraft(siteId, doc), version: current.version + 1 };
        drafts.set(siteId, next);
        return { etag: String(next.version) };
      }),
    // shortcut: checks the file and names it but keeps no bytes, so the url resolves nowhere; use the
    // json-file adapter (or a backend) to serve uploads.
    uploadAsset: async (siteId, file) => {
      find(siteId);
      const { key, kind, bytes } = prepareUpload(
        file.name,
        file.type,
        new Uint8Array(await file.arrayBuffer()),
      );
      return { kind, url: `/uploads/${key}`, bytes: bytes.length };
    },
    me: () =>
      Promise.resolve({ user: { id: "local", name: "Local owner" }, role: "owner" as const }),
    publish: notYet("publish"),
    listVersions: notYet("listVersions"),
    rollback: notYet("rollback"),
    createUpload: notYet("createUpload"),
    completeUpload: notYet("completeUpload"),
    listAssets: notYet("listAssets"),
    submitForm: notYet("submitForm"),
    listMembers: notYet("listMembers"),
    setRole: notYet("setRole"),
  };
}
