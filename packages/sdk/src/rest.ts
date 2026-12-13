import {
  MemberSchema,
  ProblemSchema,
  SignedUploadSchema,
  StoredAssetSchema,
  SubmissionPageSchema,
  VersionSchema,
} from "@site-builder/contract";
import type { Problem } from "@site-builder/contract";
import { migrate } from "@site-builder/schema";
import { z } from "zod";
import {
  ApiError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  UploadError,
  ValidationError,
} from "./errors";
import type { SiteDataProvider } from "./provider";

type Value = string | null | undefined;

/**
 * How the rest adapter signs requests in.
 * - `cookie`: the backend's session cookie (sent with `credentials: "include"`); unsafe methods
 *   also send the CSRF token the backend put in a cookie (Sanctum: `XSRF-TOKEN` to `X-XSRF-TOKEN`).
 * - `bearer`: `Authorization: Bearer <token>`; `token` is read before every request.
 * - `header`: a custom header, for example an API key.
 */
export type RestAuth =
  | { mode: "none" }
  | { mode: "cookie"; csrfCookie?: string; csrfHeader?: string }
  | { mode: "bearer"; token: () => Value | Promise<Value> }
  | { mode: "header"; name: string; value: () => Value | Promise<Value> };

/** Turns an error answer into its SDK error class. `problem` is the Problem Details body, if any. */
export function errorFrom(status: number, body: unknown, retryAfter: string | null = null) {
  const parsed = ProblemSchema.safeParse(body);
  const problem: Partial<Problem> | null = parsed.success ? parsed.data : null;
  const title = problem?.title ?? `Request failed with status ${status}`;
  switch (status) {
    case 401:
      return new UnauthorizedError(problem);
    case 403:
      return new ForbiddenError(problem);
    case 404:
      return new NotFoundError("Resource", problem);
    case 412:
      return new ConflictError("the site", problem);
    case 413:
    case 415:
    case 501:
      return new UploadError(status, title);
    case 422:
      return new ValidationError(problem?.errors ?? [], title);
    case 429: {
      const seconds = Number(retryAfter);
      return new RateLimitError(retryAfter && Number.isFinite(seconds) ? seconds : null, problem);
    }
    default:
      return new ApiError(status, problem);
  }
}

/** document.cookie in a browser; nothing elsewhere. */
function browserCookie(name: string) {
  const cookies = (globalThis as { document?: { cookie?: string } }).document?.cookie ?? "";
  for (const part of cookies.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Adapter for any backend that speaks the REST contract (packages/contract/openapi.yaml), such as the
 * dev-server routes in `@site-builder/sdk/node`. Browser-safe: it only uses `fetch`.
 */
export function createRestProvider(options: {
  /** For example `/api`. */
  baseUrl: string;
  /** Default `{ mode: "none" }`: no credentials beyond what the browser sends to the same origin. */
  auth?: RestAuth;
  fetch?: typeof fetch;
  /** Reads a cookie for the `cookie` mode's CSRF token. Default: `document.cookie`. */
  readCookie?: (name: string) => string | undefined;
}): SiteDataProvider {
  const send = options.fetch ?? ((...args) => fetch(...args));
  const auth = options.auth ?? { mode: "none" };
  const readCookie = options.readCookie ?? browserCookie;
  const site = (siteId: string) => `${options.baseUrl}/sites/${encodeURIComponent(siteId)}`;

  async function signIn(method: string, headers: Headers): Promise<RequestInit> {
    if (auth.mode === "bearer") {
      const token = await auth.token();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } else if (auth.mode === "header") {
      const value = await auth.value();
      if (value) headers.set(auth.name, value);
    } else if (auth.mode === "cookie") {
      const token = readCookie(auth.csrfCookie ?? "XSRF-TOKEN");
      if (token && !SAFE.has(method)) headers.set(auth.csrfHeader ?? "X-XSRF-TOKEN", token);
      return { credentials: "include" };
    }
    return {};
  }

  async function request(
    url: string,
    init: { method?: string; json?: unknown; headers?: HeadersInit } = {},
  ) {
    const method = init.method ?? "GET";
    const headers = new Headers(init.headers);
    if (init.json !== undefined) headers.set("Content-Type", "application/json");
    const extra = await signIn(method, headers);
    const res = await send(url, {
      method,
      headers,
      ...extra,
      ...(init.json !== undefined && { body: JSON.stringify(init.json) }),
    });
    if (res.ok) return res;
    throw errorFrom(res.status, await res.json().catch(() => null), res.headers.get("Retry-After"));
  }

  const etagOf = (res: Response) => {
    const etag = /^"([^"]+)"$/.exec(res.headers.get("ETag") ?? "")?.[1];
    if (!etag) throw new ApiError(res.status, { title: "Response has no ETag" });
    return etag;
  };
  const read = async <T>(schema: z.ZodType<T>, res: Response) => schema.parse(await res.json());

  return {
    async getPublishedSite(siteId) {
      return migrate(await (await request(`${site(siteId)}/published`)).json());
    },
    async getDraft(siteId) {
      const res = await request(`${site(siteId)}/draft`);
      return { doc: migrate(await res.json()), etag: etagOf(res) };
    },
    async saveDraft(siteId, doc, etag) {
      const res = await request(`${site(siteId)}/draft`, {
        method: "PUT",
        headers: { "If-Match": `"${etag}"` },
        json: doc,
      });
      return { etag: etagOf(res) };
    },
    async publish(siteId, note) {
      const res = await request(`${site(siteId)}/publish`, {
        method: "POST",
        json: note === undefined ? {} : { note },
      });
      return read(VersionSchema, res);
    },
    async listVersions(siteId) {
      return read(z.array(VersionSchema), await request(`${site(siteId)}/versions`));
    },
    async rollback(siteId, versionId) {
      const url = `${site(siteId)}/versions/${encodeURIComponent(versionId)}/rollback`;
      return read(VersionSchema, await request(url, { method: "POST", json: {} }));
    },
    async createUpload(siteId, intent) {
      const res = await request(`${site(siteId)}/uploads`, { method: "POST", json: intent });
      const signed = await read(SignedUploadSchema, res);
      // A backend may answer a path on itself; resolve it against the base url.
      const base = new URL(options.baseUrl, globalThis.location?.href);
      return { ...signed, url: new URL(signed.url, base).href };
    },
    async sendUpload(signed, file) {
      // No sign-in: the signed url is the permission, and it may point at storage on another host.
      const res = await send(signed.url, {
        method: signed.method,
        headers: signed.headers,
        body: file,
      });
      if (!res.ok) throw errorFrom(res.status, await res.json().catch(() => null));
    },
    async completeUpload(siteId, uploadId) {
      const url = `${site(siteId)}/uploads/${encodeURIComponent(uploadId)}/complete`;
      return read(StoredAssetSchema, await request(url, { method: "POST", json: {} }));
    },
    async listAssets(siteId) {
      return read(z.array(StoredAssetSchema), await request(`${site(siteId)}/assets`));
    },
    async submitForm(siteId, formId, data) {
      const url = `${site(siteId)}/forms/${encodeURIComponent(formId)}/submissions`;
      await request(url, { method: "POST", json: data });
    },
    async listSubmissions(siteId, { formId, cursor } = {}) {
      const query = new URLSearchParams();
      if (formId !== undefined) query.set("formId", formId);
      if (cursor !== undefined) query.set("cursor", cursor);
      const suffix = query.size > 0 ? `?${query}` : "";
      return read(
        SubmissionPageSchema,
        await request(`${site(siteId)}/forms/submissions${suffix}`),
      );
    },
    async me() {
      try {
        return await read(MemberSchema, await request(`${options.baseUrl}/me`));
      } catch (error) {
        if (error instanceof UnauthorizedError) return null;
        throw error;
      }
    },
    async listMembers(siteId) {
      return read(z.array(MemberSchema), await request(`${site(siteId)}/members`));
    },
    async setRole(siteId, userId, role) {
      const url = `${site(siteId)}/members/${encodeURIComponent(userId)}`;
      await request(url, { method: "PUT", json: { role } });
    },
  };
}
