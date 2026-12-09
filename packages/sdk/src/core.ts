import {
  allows,
  FormSubmissionSchema,
  HONEYPOT_FIELD,
  IdSchema,
  mayAssignRole,
  PublishSchema,
  RoleSchema,
} from "@site-builder/contract";
import type { FormSubmission, Member, Operation, User, Version } from "@site-builder/contract";
import type { SiteDocument } from "@site-builder/schema";
import type { z } from "zod";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "./errors";
import { parseDraft } from "./parse-draft";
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
  addSubmission(siteId: string, formId: string, data: FormSubmission, at: string): Promise<void>;
}

export const LOCAL_OWNER: User = { id: "local", name: "Local owner" };

export interface ProviderOptions {
  /** The signed-in user; null for an anonymous caller. Default `LOCAL_OWNER`. */
  user?: User | null;
  /** The install's members (one site per install, so they hold for every site). Default: `LOCAL_OWNER` as owner. */
  members?: readonly Member[];
}

type Core = Omit<
  SiteDataProvider,
  "createUpload" | "completeUpload" | "listAssets" | "uploadAsset"
>;

const fieldErrors = (error: z.ZodError, base = "") =>
  error.issues.map((issue) => ({
    pointer: `${base}/${issue.path.join("/")}`,
    detail: issue.message,
  }));

/** The provider logic shared by the memory and json-file adapters. */
export function createProvider(store: SiteStore, options: ProviderOptions = {}): Core {
  const user = options.user === undefined ? LOCAL_OWNER : options.user;
  const members = new Map(
    (options.members ?? [{ user: LOCAL_OWNER, role: "owner" as const }]).map((m) => [
      m.user.id,
      structuredClone(m),
    ]),
  );
  const self = () => (user ? members.get(user.id) : undefined);

  // Writes run one at a time, so two of them cannot both pass a check on the same state.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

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

  // `Promise.resolve().then` turns a throw in a guard into a rejection, as callers expect.
  const run = <T>(task: () => T | Promise<T>) => Promise.resolve().then(task);

  return {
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
        await store.addSubmission(siteId, formId, fields, now());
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
}
