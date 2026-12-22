import {
  allows,
  FormSubmissionSchema,
  HONEYPOT_FIELD,
  IdSchema,
  mayAssignRole,
  PublishSchema,
  RoleSchema,
  SUBMISSIONS_PAGE_SIZE,
  UploadIntentSchema,
} from "@site-builder/contract";
import type {
  Member,
  Operation,
  SignedUpload,
  StoredAsset,
  Submission,
  UploadIntent,
  User,
  Version,
} from "@site-builder/contract";
import type { SiteDocument } from "@site-builder/schema";
import type { z } from "zod";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UploadError,
  ValidationError,
} from "./errors";
import { scriptedFill } from "./fill-script";
import { parseDraft } from "./parse-draft";
import { optimiseUpload, prepareUpload, type OptimiseFile } from "./upload";
import type { SiteDataProvider } from "./provider";

/** A version with the document it published. */
export type StoredVersion = Version & { doc: SiteDocument };

/**
 * Where an adapter keeps a site's data. `createProvider` checks roles, validates and orders writes;
 * a store only reads and writes. Every method is called with a site id that `has` accepted.
 */
export interface SiteStore {
  has(siteId: string): boolean;
  published(siteId: string): Promise<SiteDocument>;
  setPublished(siteId: string, doc: SiteDocument): Promise<void>;
  /** Falls back to the published document when the site was never edited. */
  draft(siteId: string): Promise<{ doc: SiteDocument; etag: string }>;
  /** Resolves with the new etag. */
  setDraft(siteId: string, doc: SiteDocument): Promise<string>;
  /** Oldest first. */
  versions(siteId: string): Promise<StoredVersion[]>;
  addVersion(siteId: string, version: StoredVersion): Promise<void>;
  addSubmission(siteId: string, submission: Submission): Promise<void>;
  /** Oldest first. */
  submissions(siteId: string): Promise<Submission[]>;
  /** Oldest first. */
  assets(siteId: string): Promise<StoredAsset[]>;
  addAsset(siteId: string, asset: StoredAsset): Promise<void>;
  /** Back to the seed documents: drafts, versions, assets records and submissions are gone. */
  reset(): Promise<void>;
  /** Stores a checked file under a generated `key` and resolves with the url the site serves it at. Absent: uploads answer 501. */
  saveFile?(siteId: string, key: string, bytes: Uint8Array): Promise<string>;
}

export const LOCAL_OWNER: User = { id: "local", name: "Local owner" };

export interface ProviderOptions {
  /** How long a scripted fill takes to answer. Default 1200 ms. */
  fillDelayMs?: number;
  /** The signed-in user; null for an anonymous caller. Default `LOCAL_OWNER`. */
  user?: User | null;
  /** The install's members (one site per install, so they hold for every site). Default: `LOCAL_OWNER` as owner. */
  members?: readonly Member[];
  /** Where `createUpload` sends files: `<uploadTarget>/<uploadId>?token=...`. Default `/api/uploads`, the middleware's route. */
  uploadTarget?: string;
  /** Compresses each model and image `completeUpload` stores. Default: files are stored as sent. */
  optimise?: OptimiseFile;
}

/**
 * A local provider. On top of the contract it takes the bytes of a signed upload (the middleware's
 * `PUT` route), acts as another user over the same data (`as`, for a server with many users), and
 * resets to its seed (`reset`, for `POST /__test/reset`).
 */
export type LocalProvider = SiteDataProvider & {
  receiveUpload(uploadId: string, token: string, bytes: Uint8Array): Promise<void>;
  as(user: User | null): LocalProvider;
  reset(): Promise<void>;
};

const UPLOAD_TTL_MS = 15 * 60_000;
// shortcut: pending uploads (and their bytes, up to 50 MB each) live in memory, at most this many; a
// real backend keeps them in storage.
const MAX_PENDING_UPLOADS = 20;

const fieldErrors = (error: z.ZodError, base = "") =>
  error.issues.map((issue) => ({
    pointer: `${base}/${issue.path.join("/")}`,
    detail: issue.message,
  }));

/** The provider logic shared by the memory and json-file adapters. */
export function createProvider(store: SiteStore, options: ProviderOptions = {}): LocalProvider {
  const seed = options.members ?? [{ user: LOCAL_OWNER, role: "owner" as const }];
  const members = new Map<string, Member>();
  const seedMembers = () => {
    members.clear();
    for (const m of seed) members.set(m.user.id, structuredClone(m));
  };
  seedMembers();
  const pending = new Map<
    string,
    { siteId: string; intent: UploadIntent; token: string; expires: number; bytes?: Uint8Array }
  >();
  const target = options.uploadTarget ?? "/api/uploads";
  const randomHex = (bytes: number) =>
    [...crypto.getRandomValues(new Uint8Array(bytes))]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("");
  function received(uploadId: string, token: string) {
    const upload = pending.get(uploadId);
    if (!upload || upload.token !== token || upload.expires < Date.now()) {
      throw new NotFoundError("Upload");
    }
    return upload;
  }
  function receiveUpload(uploadId: string, token: string, bytes: Uint8Array) {
    return run(() => {
      const upload = received(uploadId, token);
      if (bytes.length > upload.intent.bytes) {
        throw new UploadError(413, "The file is larger than announced.");
      }
      upload.bytes = bytes;
    });
  }

  // `Promise.resolve().then` turns a throw in a guard into a rejection, as callers expect.
  const run = <T>(task: () => T | Promise<T>) => Promise.resolve().then(task);

  // Writes run one at a time (for every user), so two of them cannot both pass a check on the same state.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

  const reset = () =>
    serial(async () => {
      seedMembers();
      pending.clear();
      await store.reset();
    });

  /** The provider as seen by one user; every view shares the data above. */
  const view = (user: User | null): LocalProvider => {
    const self = () => (user ? members.get(user.id) : undefined);

    /** The role check comes first, so a stranger learns nothing about which sites exist. */
    function guard(operation: Operation, siteId: string) {
      const role = self()?.role ?? null;
      if (!allows(operation, user !== null, role)) {
        throw user ? new ForbiddenError() : new UnauthorizedError();
      }
      if (!store.has(siteId)) throw new NotFoundError(`Site ${siteId}`);
      return role;
    }
    const now = () => new Date().toISOString();
    const strip = (version: StoredVersion): Version => {
      const copy: Partial<StoredVersion> = { ...version };
      delete copy.doc;
      return copy as Version;
    };

    async function release(siteId: string, doc: SiteDocument, note?: string) {
      const version: StoredVersion = {
        id: crypto.randomUUID(),
        createdAt: now(),
        createdBy: structuredClone(user!),
        ...(note && { note }),
        doc,
      };
      await store.setPublished(siteId, doc);
      await store.addVersion(siteId, version);
      return strip(version);
    }

    return {
      as: view,
      reset,
      // Scripted, so it writes nothing: whoever may save the draft may ask.
      fillShape: (siteId, request, signal) =>
        run(() => {
          guard("saveDraft", siteId);
          return scriptedFill(request, signal, options.fillDelayMs);
        }),
      createUpload: (siteId, intent) =>
        run((): SignedUpload => {
          guard("createUpload", siteId);
          if (!store.saveFile) throw new UploadError(501, "Uploads are not configured.");
          const body = UploadIntentSchema.safeParse(intent);
          if (!body.success) throw new ValidationError(fieldErrors(body.error));
          for (const [id, upload] of pending) if (upload.expires < Date.now()) pending.delete(id);
          if (pending.size >= MAX_PENDING_UPLOADS) {
            throw new UploadError(413, "Too many uploads at once. Try again in a few minutes.");
          }
          const uploadId = crypto.randomUUID();
          const token = randomHex(16);
          const expires = Date.now() + UPLOAD_TTL_MS;
          pending.set(uploadId, { siteId, intent: body.data, token, expires });
          return {
            uploadId,
            url: `${target}/${uploadId}?token=${token}`,
            method: "PUT",
            headers: { "Content-Type": body.data.contentType || "application/octet-stream" },
            expiresAt: new Date(expires).toISOString(),
          };
        }),
      receiveUpload,
      sendUpload: async (signed, file) => {
        const token = new URL(signed.url, "http://local").searchParams.get("token") ?? "";
        await receiveUpload(signed.uploadId, token, new Uint8Array(await file.arrayBuffer()));
      },
      completeUpload: (siteId, uploadId) =>
        run(() => guard("completeUpload", siteId)).then(async () => {
          const upload = pending.get(uploadId);
          if (!upload || upload.siteId !== siteId) throw new NotFoundError("Upload");
          if (!upload.bytes) {
            throw new ValidationError([
              { pointer: "/", detail: "The file has not been sent yet." },
            ]);
          }
          pending.delete(uploadId);
          const { name, contentType } = upload.intent;
          const file = await optimiseUpload(
            prepareUpload(name, contentType, upload.bytes),
            options.optimise,
          );
          const asset: StoredAsset = {
            id: uploadId,
            kind: file.kind,
            url: await store.saveFile!(siteId, file.key, file.bytes),
            bytes: file.bytes.length,
            originalBytes: file.originalBytes,
            contentType: file.contentType,
            createdAt: now(),
          };
          await store.addAsset(siteId, asset);
          return asset;
        }),
      listAssets: (siteId) =>
        run(() => {
          guard("listAssets", siteId);
          return store.assets(siteId);
        }),
      getPublishedSite: (siteId) =>
        run(() => {
          guard("getPublishedSite", siteId);
          return store.published(siteId);
        }),
      getDraft: (siteId) =>
        run(() => {
          guard("getDraft", siteId);
          return store.draft(siteId);
        }),
      saveDraft: (siteId, doc, etag) =>
        run(() => guard("saveDraft", siteId)).then(() =>
          serial(async () => {
            if (etag !== (await store.draft(siteId)).etag) throw new ConflictError(siteId);
            return { etag: await store.setDraft(siteId, parseDraft(siteId, doc)) };
          }),
        ),
      publish: (siteId, note) =>
        run(() => {
          guard("publish", siteId);
          const body = PublishSchema.safeParse({ note });
          if (!body.success) throw new ValidationError(fieldErrors(body.error));
        }).then(() => serial(async () => release(siteId, (await store.draft(siteId)).doc, note))),
      listVersions: (siteId) =>
        run(async () => {
          guard("listVersions", siteId);
          return (await store.versions(siteId)).map(strip).reverse();
        }),
      rollback: (siteId, versionId) =>
        run(() => guard("rollback", siteId)).then(() =>
          serial(async () => {
            const target = (await store.versions(siteId)).find((v) => v.id === versionId);
            if (!target) throw new NotFoundError(`Version ${versionId}`);
            // The draft moves too (with a new etag), so an editor with the old draft open gets a conflict.
            await store.setDraft(siteId, target.doc);
            return release(siteId, target.doc, `Rollback to ${versionId}`);
          }),
        ),
      submitForm: (siteId, formId, data) =>
        run(async () => {
          guard("submitForm", siteId);
          const id = IdSchema.safeParse(formId);
          if (!id.success) throw new ValidationError(fieldErrors(id.error, "/formId"));
          const body = FormSubmissionSchema.safeParse(data);
          if (!body.success) throw new ValidationError(fieldErrors(body.error));
          const { [HONEYPOT_FIELD]: trap, ...fields } = body.data;
          if (trap !== undefined && trap !== "") return;
          await store.addSubmission(siteId, {
            id: crypto.randomUUID(),
            formId,
            data: fields,
            createdAt: now(),
          });
        }),
      listSubmissions: (siteId, { formId, cursor } = {}) =>
        run(async () => {
          guard("listSubmissions", siteId);
          if (formId !== undefined) {
            const id = IdSchema.safeParse(formId);
            if (!id.success) throw new ValidationError(fieldErrors(id.error, "/formId"));
          }
          // Newest first. A cursor is the id of the last item of the previous page, so a submission
          // that arrives meanwhile shifts nothing.
          const all = (await store.submissions(siteId))
            .filter((s) => formId === undefined || s.formId === formId)
            .reverse();
          const start = cursor === undefined ? 0 : all.findIndex((s) => s.id === cursor) + 1;
          if (start === 0 && cursor !== undefined) {
            throw new ValidationError([{ pointer: "/cursor", detail: "Unknown cursor" }]);
          }
          const items = all.slice(start, start + SUBMISSIONS_PAGE_SIZE);
          const more = start + items.length < all.length;
          return structuredClone({ items, nextCursor: more ? items.at(-1)!.id : null });
        }),
      me: () => run(() => structuredClone(self() ?? null)),
      listMembers: (siteId) =>
        run(() => {
          guard("listMembers", siteId);
          return [...members.values()].map((m) => structuredClone(m));
        }),
      setRole: (siteId, userId, role) =>
        run(() => guard("setRole", siteId)).then((actor) =>
          serial(() => {
            const next = RoleSchema.safeParse(role);
            if (!next.success) throw new ValidationError(fieldErrors(next.error, "/role"));
            const target = members.get(userId);
            if (!target) throw new NotFoundError(`Member ${userId}`);
            if (!mayAssignRole(actor!, target.role, next.data)) throw new ForbiddenError();
            const owners = [...members.values()].filter((m) => m.role === "owner").length;
            if (target.role === "owner" && next.data !== "owner" && owners === 1) {
              throw new ValidationError(
                [{ pointer: "/role", detail: "A site needs at least one owner." }],
                "Last owner",
              );
            }
            target.role = next.data;
            return Promise.resolve();
          }),
        ),
    };
  };

  return view(options.user === undefined ? LOCAL_OWNER : options.user);
}
