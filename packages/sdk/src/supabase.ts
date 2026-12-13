// Supabase entry (`@site-builder/sdk/supabase`): keeps supabase-js out of bundles that do not use it.
import type {
  Member,
  SignedUpload,
  StoredAsset,
  SubmissionPage,
  Version,
} from "@site-builder/contract";
import { migrate } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, UnauthorizedError, ValidationError } from "./errors";
import { parseDraft } from "./parse-draft";
import type { SessionAuth, SiteDataProvider } from "./provider";
import { errorFrom } from "./rest";

// For the edge functions in backends/supabase.
export { prepareUpload } from "./upload";

/**
 * Turns a PostgREST error into its SDK error class. The contract functions raise `PT<status>` with
 * Problem Details fields (such as `errors`) as JSON in `details`; any other error keeps the HTTP status.
 */
export function errorFromPostgrest(
  error: { code?: string; message: string; details?: string | null },
  status: number,
) {
  const code = /^PT(\d{3})$/.exec(error.code ?? "")?.[1];
  const httpStatus = code ? Number(code) : status;
  let fields: unknown = {};
  try {
    fields = JSON.parse(error.details ?? "");
  } catch {
    // Not one of ours: the message is all there is.
  }
  return errorFrom(httpStatus, {
    title: error.message,
    status: httpStatus,
    ...(typeof fields === "object" && fields),
  });
}

/** Calls a database function; rejects with the SDK error class. */
export async function rpc<T>(client: SupabaseClient, name: string, args: object = {}) {
  const res: {
    data: unknown;
    error: Parameters<typeof errorFromPostgrest>[0] | null;
    status: number;
  } = await client.rpc(name, args);
  if (res.error) throw errorFromPostgrest(res.error, res.status);
  return res.data as T;
}

/**
 * Adapter for the Supabase backend (backends/supabase): database functions for the contract, Storage
 * signed upload URLs for files, and edge functions to check an upload and to rate-limit forms.
 * `client` carries the session: sign in with `client.auth` and every call acts as that user.
 */
export function createSupabaseProvider(client: SupabaseClient): SiteDataProvider {
  const call = <T>(name: string, args?: object) => rpc<T>(client, name, args);

  async function invoke<T>(name: string, body: object) {
    const result: { data: unknown; error: unknown } = await client.functions.invoke(name, { body });
    const error = result.error as (Error & { context?: unknown }) | null;
    if (error) {
      const res = error.context;
      if (!(res instanceof Response)) throw error;
      throw errorFrom(
        res.status,
        await res.json().catch(() => null),
        res.headers.get("Retry-After"),
      );
    }
    return result.data as T;
  }

  return {
    getPublishedSite: async (siteId) =>
      migrate(await call<SiteDocument>("get_published", { site_id: siteId })),
    async getDraft(siteId) {
      const { doc, etag } = await call<{ doc: unknown; etag: string }>("get_draft", {
        site_id: siteId,
      });
      return { doc: migrate(doc), etag };
    },
    async saveDraft(siteId, doc, etag) {
      try {
        return { etag: await call<string>("save_draft", { site_id: siteId, doc, etag }) };
      } catch (error) {
        // The database's JSON Schema check has no field pointers; the same check here has them.
        if (error instanceof ValidationError) parseDraft(siteId, doc);
        throw error;
      }
    },
    publish: (siteId, note) => call<Version>("publish", { site_id: siteId, note: note ?? null }),
    listVersions: (siteId) => call<Version[]>("list_versions", { site_id: siteId }),
    rollback: (siteId, versionId) =>
      call<Version>("rollback", { site_id: siteId, version_id: versionId }),
    async createUpload(siteId, intent): Promise<SignedUpload> {
      const upload = await call<{ uploadId: string; path: string; expiresAt: string }>(
        "create_upload",
        {
          site_id: siteId,
          name: intent.name,
          content_type: intent.contentType,
          bytes: intent.bytes,
        },
      );
      const { data, error } = await client.storage
        .from("uploads")
        .createSignedUploadUrl(upload.path);
      if (error) throw errorFrom(500, { title: error.message, status: 500 });
      return {
        uploadId: upload.uploadId,
        url: data.signedUrl,
        method: "PUT",
        headers: { "Content-Type": intent.contentType || "application/octet-stream" },
        expiresAt: upload.expiresAt,
      };
    },
    async sendUpload(signed, file) {
      const res = await fetch(signed.url, {
        method: signed.method,
        headers: signed.headers,
        body: file,
      });
      if (!res.ok) throw errorFrom(res.status, await res.json().catch(() => null));
    },
    completeUpload: (siteId, uploadId) =>
      invoke<StoredAsset>("complete-upload", { siteId, uploadId }),
    listAssets: (siteId) => call<StoredAsset[]>("list_assets", { site_id: siteId }),
    async submitForm(siteId, formId, data) {
      await invoke("submit-form", { siteId, formId, data });
    },
    listSubmissions: (siteId, { formId, cursor } = {}) =>
      call<SubmissionPage>("list_submissions", {
        site_id: siteId,
        form_id: formId ?? null,
        page_cursor: cursor ?? null,
      }),
    me: () => call<Member | null>("me"),
    listMembers: (siteId) => call<Member[]>("list_members", { site_id: siteId }),
    async setRole(siteId, userId, role) {
      await call("set_role", { site_id: siteId, user_id: userId, role });
    },
  };
}

/** Email and password sign-in on `client`; the provider made from the same client acts as that user. */
export function supabaseAuth(client: SupabaseClient): SessionAuth {
  return {
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) return;
      // Auth answers 400 for a wrong email or password; say no more than that.
      if (error.status === 400) {
        throw new UnauthorizedError({ title: "Wrong email or password" });
      }
      throw new ApiError(error.status ?? 500, { title: error.message });
    },
    async signOut() {
      // Signs out this browser only (`local`): other devices keep their sessions.
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw new ApiError(error.status ?? 500, { title: error.message });
    },
  };
}

/**
 * A browser client for the project at `url` (its publishable or anon key, public by design) and
 * the provider and auth on it. The session is kept in local storage and refreshed by supabase-js.
 */
export function connectSupabase(url: string, key: string) {
  const client = createClient(url, key);
  return { provider: createSupabaseProvider(client), auth: supabaseAuth(client) };
}
