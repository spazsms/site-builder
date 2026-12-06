import type { SiteDocument } from "@site-builder/schema";
import type { UploadedAsset } from "./upload";

export type Role = "owner" | "admin" | "editor" | "viewer";

export interface User {
  id: string;
  name: string;
}

/** Thrown when a site id is unknown. */
export class NotFoundError extends Error {
  constructor(siteId: string) {
    super(`Site ${siteId} not found`);
    this.name = "NotFoundError";
  }
}

/** Thrown by `saveDraft` when the etag is not the current one: someone else saved first. */
export class ConflictError extends Error {
  constructor(siteId: string) {
    super(`Draft of ${siteId} changed since it was loaded`);
    this.name = "ConflictError";
  }
}

/** The only way apps read or write site data. docs/PLAN.md lists the methods later phases add. */
export interface SiteDataProvider {
  /** Resolves with the published document at the current schema version. Rejects if unknown. */
  getPublishedSite(siteId: string): Promise<SiteDocument>;
  /** The working copy and its etag. A site that was never edited starts as a copy of the published one. */
  getDraft(siteId: string): Promise<{ doc: SiteDocument; etag: string }>;
  /** Replaces the draft. Rejects with `ConflictError` if `etag` is stale, and with a Zod error if `doc` is invalid. */
  saveDraft(siteId: string, doc: SiteDocument, etag: string): Promise<{ etag: string }>;
  /**
   * Stores a model (GLB) or image (PNG, JPEG, WebP) as sent and answers where the site serves it.
   * Rejects with `UploadError` for another type or a file over `MAX_UPLOAD_BYTES`. The caller adds
   * the asset record to the document; Phase 4's pipeline will replace the file with an optimised one.
   */
  uploadAsset(siteId: string, file: File): Promise<UploadedAsset>;
  /** The signed-in user and their role, or null when signed out. */
  me(): Promise<{ user: User; role: Role } | null>;
}
