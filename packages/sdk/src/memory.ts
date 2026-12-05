import { migrate } from "@site-builder/schema";
import type { SiteDataProvider } from "./provider";

/** In-memory adapter for local development and tests. Throws if any document fails `migrate()`. */
export function createMemoryProvider(documents: readonly unknown[]): SiteDataProvider {
  const sites = new Map(
    documents.map((input) => {
      const doc = migrate(input);
      return [doc.site.id, doc];
    }),
  );
  return {
    getPublishedSite(siteId) {
      const doc = sites.get(siteId);
      // A copy, so a caller that edits the result cannot change what the next read returns.
      return doc
        ? Promise.resolve(structuredClone(doc))
        : Promise.reject(new Error(`Site ${siteId} not found`));
    },
  };
}
