import type { SiteDocument } from "@site-builder/schema";

/** The only way apps read or write site data. docs/PLAN.md lists the methods later phases add. */
export interface SiteDataProvider {
  /** Resolves with the published document at the current schema version. Rejects if unknown. */
  getPublishedSite(siteId: string): Promise<SiteDocument>;
}
