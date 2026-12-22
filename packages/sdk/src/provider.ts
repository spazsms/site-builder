import type {
  FillRequest,
  FillResult,
  FormSubmission,
  Member,
  Role,
  SignedUpload,
  StoredAsset,
  SubmissionPage,
  UploadIntent,
  User,
  Version,
} from "@site-builder/contract";
import type { SiteDocument } from "@site-builder/schema";

export type { Role, User };

/**
 * The only way apps read or write site data (docs/PLAN.md). Failures reject with the classes in
 * `./errors`: `UnauthorizedError`, `ForbiddenError` (the role in `ACCESS` from the contract),
 * `NotFoundError`, `ConflictError`, `ValidationError`, `RateLimitError`, `UploadError`, else `ApiError`.
 */
export interface SiteDataProvider {
  /** Resolves with the published document at the current schema version. */
  getPublishedSite(siteId: string): Promise<SiteDocument>;
  /** The working copy and its etag. A site that was never edited starts as a copy of the published one. */
  getDraft(siteId: string): Promise<{ doc: SiteDocument; etag: string }>;
  /** Replaces the draft. `ConflictError` if `etag` is stale, `ValidationError` if `doc` is invalid. */
  saveDraft(siteId: string, doc: SiteDocument, etag: string): Promise<{ etag: string }>;
  /** Makes the current draft the published site and records it as a new version. */
  publish(siteId: string, note?: string): Promise<Version>;
  /** Newest first. */
  listVersions(siteId: string): Promise<Version[]>;
  /** Publishes the document of an earlier version again (and makes it the draft): a new version. */
  rollback(siteId: string, versionId: string): Promise<Version>;
  /** Asks where to send a file; `sendUpload` it, then call `completeUpload`. `uploadFile` does all three. */
  createUpload(siteId: string, intent: UploadIntent): Promise<SignedUpload>;
  /**
   * Sends the file as `signed` says (an SDK step, not a contract route: the target is storage, or the
   * backend's own upload route). Remote adapters `PUT` with fetch; local ones take the bytes directly.
   */
  sendUpload(signed: SignedUpload, file: Blob): Promise<void>;
  /** Checks the sent file (type from its bytes, size) and records it. `UploadError` if refused. */
  completeUpload(siteId: string, uploadId: string): Promise<StoredAsset>;
  listAssets(siteId: string): Promise<StoredAsset[]>;
  /** Public and rate-limited (`RateLimitError`). */
  submitForm(siteId: string, formId: string, data: FormSubmission): Promise<void>;
  /**
   * Stored submissions, newest first, 50 a page. Owners and admins only (they hold personal data).
   * Pass the previous page's `nextCursor` as `cursor`; `ValidationError` for one the backend does not know.
   */
  listSubmissions(
    siteId: string,
    options?: { formId?: string; cursor?: string },
  ): Promise<SubmissionPage>;
  /** The signed-in user and their role on the site, or null when signed out. */
  me(): Promise<Member | null>;
  listMembers(siteId: string): Promise<Member[]>;
  /** Owners and admins only; an admin cannot change an owner or make one (`mayAssignRole`). */
  setRole(siteId: string, userId: string, role: Role): Promise<void>;
  /**
   * "Ask Claude": content for one shape. Optional: an adapter without it has no prompt box.
   * `signal` cancels, and the promise then rejects with an `AbortError`.
   */
  fillShape?(siteId: string, request: FillRequest, signal?: AbortSignal): Promise<FillResult>;
}

/**
 * Email and password sessions, for backends that have them (Supabase). Local adapters have none:
 * every call is the local owner. `signIn` rejects with `UnauthorizedError` for a wrong email or password.
 */
export interface SessionAuth {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}
