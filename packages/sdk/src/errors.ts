import type { FieldError, Problem } from "@site-builder/contract";

type ProblemBody = Partial<Problem> | null;

/**
 * Every failure a `SiteDataProvider` reports. Each contract status has its own subclass, so callers
 * test with `instanceof`; `status` is the HTTP status a backend answers with, `problem` the body.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemBody,
  ) {
    super(problem?.title ?? `Request failed with status ${status}`);
    this.name = "ApiError";
  }
}

/** 401: not signed in, or the session ended. */
export class UnauthorizedError extends ApiError {
  constructor(problem: ProblemBody = null) {
    super(401, problem ?? { title: "Not signed in" });
    this.name = "UnauthorizedError";
  }
}

/** 403: signed in, but the role does not allow it. */
export class ForbiddenError extends ApiError {
  constructor(problem: ProblemBody = null) {
    super(403, problem ?? { title: "Not allowed for your role" });
    this.name = "ForbiddenError";
  }
}

/** 404: an unknown site, version, upload or member. */
export class NotFoundError extends ApiError {
  constructor(what: string, problem: ProblemBody = null) {
    super(404, problem ?? { title: `${what} not found` });
    this.name = "NotFoundError";
  }
}

/** 412: `saveDraft` with an etag that is not the current one: someone else saved first. */
export class ConflictError extends ApiError {
  constructor(siteId: string, problem: ProblemBody = null) {
    super(
      412,
      problem ?? {
        title: "Draft changed",
        detail: `The draft of ${siteId} changed since it was loaded. Reload it and try again.`,
      },
    );
    this.name = "ConflictError";
  }
}

/** 422: the body failed validation. `errors` point at the fields. */
export class ValidationError extends ApiError {
  readonly errors: FieldError[];
  constructor(errors: FieldError[], title = "Invalid request") {
    super(422, { title, errors });
    this.name = "ValidationError";
    this.errors = errors;
    this.message = `${title}: ${errors.map((e) => `${e.pointer} ${e.detail}`).join("; ")}`;
  }
}

/** 429: too many requests (form submissions). `retryAfter` is in seconds, when the server said. */
export class RateLimitError extends ApiError {
  constructor(
    readonly retryAfter: number | null,
    problem: ProblemBody = null,
  ) {
    super(429, problem ?? { title: "Too many requests" });
    this.name = "RateLimitError";
  }
}

/** 413, 415 or 501: an upload that is not accepted, or uploads not configured. */
export class UploadError extends ApiError {
  declare readonly status: 413 | 415 | 501;
  constructor(status: 413 | 415 | 501, message: string) {
    super(status, { title: message });
    this.name = "UploadError";
  }
}

// shortcut: a 501 for the methods phase 3 adds, until steps 2, 3 and 6 build them in each adapter; delete then.
export const notYet = (method: string) => () =>
  Promise.reject(new ApiError(501, { title: `${method} is not implemented yet` }));
