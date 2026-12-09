import { MemberSchema } from "@site-builder/contract";
import { migrate } from "@site-builder/schema";
import { z } from "zod";
import { ApiError, ConflictError, NotFoundError, notYet } from "./errors";
import type { SiteDataProvider } from "./provider";

const UploadedSchema = z.object({
  kind: z.enum(["model", "image"]),
  url: z.string(),
  bytes: z.number(),
});

/**
 * Adapter for any backend that speaks the REST contract in docs/PLAN.md (the dev-server routes in
 * `@site-builder/sdk/node` do). Browser-safe: it only uses `fetch`.
 */
export function createRestProvider(options: {
  /** For example `/api`. */
  baseUrl: string;
  fetch?: typeof fetch;
}): SiteDataProvider {
  const send = options.fetch ?? ((...args) => fetch(...args));
  const site = (siteId: string) => `${options.baseUrl}/sites/${encodeURIComponent(siteId)}`;

  async function request(siteId: string | null, url: string, init?: RequestInit) {
    const res = await send(url, init);
    if (res.ok) return res;
    const problem = (await res.json().catch(() => null)) as ApiError["problem"];
    if (res.status === 412) throw new ConflictError(siteId ?? "", problem);
    if (res.status === 404 && siteId) throw new NotFoundError(`Site ${siteId}`, problem);
    throw new ApiError(res.status, problem);
  }

  const etagOf = (res: Response) => /^"([^"]+)"$/.exec(res.headers.get("ETag") ?? "")?.[1];

  return {
    async getPublishedSite(siteId) {
      const res = await request(siteId, `${site(siteId)}/published`);
      return migrate(await res.json());
    },
    async getDraft(siteId) {
      const res = await request(siteId, `${site(siteId)}/draft`);
      const etag = etagOf(res);
      if (!etag) throw new ApiError(res.status, { title: "Response has no ETag" });
      return { doc: migrate(await res.json()), etag };
    },
    async saveDraft(siteId, doc, etag) {
      const res = await request(siteId, `${site(siteId)}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "If-Match": `"${etag}"` },
        body: JSON.stringify(doc),
      });
      const next = etagOf(res);
      if (!next) throw new ApiError(res.status, { title: "Response has no ETag" });
      return { etag: next };
    },
    async uploadAsset(siteId, file) {
      const res = await request(siteId, `${site(siteId)}/assets`, {
        method: "POST",
        // The custom header makes this a preflighted request (see the middleware).
        headers: { "Content-Type": file.type, "X-Filename": encodeURIComponent(file.name) },
        body: file,
      });
      return UploadedSchema.parse(await res.json());
    },
    async me() {
      const res = await send(`${options.baseUrl}/me`);
      if (res.status === 401) return null;
      if (!res.ok) throw new ApiError(res.status, null);
      return MemberSchema.parse(await res.json());
    },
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
