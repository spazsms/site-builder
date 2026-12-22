import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { FillRequest } from "@site-builder/contract";
import type { SiteDocument } from "@site-builder/schema";
import type { Role, SiteDataProvider } from "../provider";
import { uploadFile } from "../upload";
import { useSiteDataProvider } from "./context";
import {
  draftOptions,
  membersOptions,
  meOptions,
  publishedOptions,
  siteKeys,
  submissionsOptions,
  versionsOptions,
} from "./queries";

export const useDraft = (siteId: string) => useQuery(draftOptions(useSiteDataProvider(), siteId));

export const useMe = () => useQuery(meOptions(useSiteDataProvider()));

/**
 * Saves with the etag the caller loaded. On success the cache holds the saved document and its new
 * etag, so the next save needs no refetch. A `ConflictError` leaves the cache as it was.
 */
export function useSaveDraft(siteId: string) {
  const provider = useSiteDataProvider();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { doc: SiteDocument; etag: string }) =>
      provider.saveDraft(siteId, input.doc, input.etag),
    onSuccess: ({ etag }, { doc }) => {
      client.setQueryData(siteKeys.draft(siteId), { doc, etag });
    },
  });
}

/**
 * Fetches the server's current draft and puts it in the cache, so the next save uses its etag.
 * Resolves with it: after a `ConflictError` the caller decides whether to open it or save over it.
 */
export function useRefreshDraft(siteId: string) {
  const provider = useSiteDataProvider();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => provider.getDraft(siteId),
    onSuccess: (draft) => {
      client.setQueryData(siteKeys.draft(siteId), draft);
    },
  });
}

/** Uploads a model or image (`uploadFile`) and resolves with the stored asset; the caller records it in the document. */
export function useUploadAsset(siteId: string) {
  const provider = useSiteDataProvider();
  return useMutation({ mutationFn: (file: File) => uploadFile(provider, siteId, file) });
}

/**
 * Asks for the content of one shape. Only for a provider that has `fillShape`: check it before
 * showing anything that calls this.
 */
export function useFillShape(siteId: string) {
  const provider = useSiteDataProvider();
  return useMutation({
    mutationFn: (input: { request: FillRequest; signal?: AbortSignal }) =>
      provider.fillShape!(siteId, input.request, input.signal),
  });
}

/** The site's members. Owners and admins only: anyone else gets `ForbiddenError`. */
export const useMembers = (siteId: string, enabled = true) =>
  useQuery({ ...membersOptions(useSiteDataProvider(), siteId), enabled });

/** Changes a member's role, then refetches the members and `me` (the caller may have changed their own). */
export function useSetRole(siteId: string) {
  const provider = useSiteDataProvider();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; role: Role }) =>
      provider.setRole(siteId, input.userId, input.role),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: siteKeys.members(siteId) }),
        client.invalidateQueries({ queryKey: siteKeys.me() }),
      ]),
  });
}

export const usePublished = (siteId: string, enabled = true) =>
  useQuery({ ...publishedOptions(useSiteDataProvider(), siteId), enabled });

/** Form submissions, newest first, 50 a page. Owners and admins only: anyone else gets `ForbiddenError`. */
export const useSubmissions = (siteId: string, formId?: string, enabled = true) =>
  useInfiniteQuery({ ...submissionsOptions(useSiteDataProvider(), siteId, formId), enabled });

export const useVersions = (siteId: string, enabled = true) =>
  useQuery({ ...versionsOptions(useSiteDataProvider(), siteId), enabled });

/**
 * After publish or rollback: refetch the published document and versions, and the draft. The
 * cached draft is replaced only when its etag changed (a rollback), because the studio reads a new
 * `doc` object as unsaved edits.
 */
async function afterRelease(client: QueryClient, provider: SiteDataProvider, siteId: string) {
  // Typed key, so the cache entry reads as the draft.
  const key = draftOptions(provider, siteId).queryKey;
  await Promise.all([
    client.invalidateQueries({ queryKey: siteKeys.published(siteId) }),
    client.invalidateQueries({ queryKey: siteKeys.versions(siteId) }),
    provider.getDraft(siteId).then((latest) => {
      if (client.getQueryData(key)?.etag !== latest.etag) client.setQueryData(key, latest);
    }),
  ]);
}

/** Publishes the saved draft (save pending edits first) and resolves with the new version. */
export function usePublish(siteId: string) {
  const provider = useSiteDataProvider();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) => provider.publish(siteId, note),
    onSuccess: () => afterRelease(client, provider, siteId),
  });
}

/**
 * Restores a version to the published site and the draft. Afterwards the cache holds the new
 * draft and etag: the caller opens it, or its next save would write the old edits over the rollback.
 */
export function useRollback(siteId: string) {
  const provider = useSiteDataProvider();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => provider.rollback(siteId, versionId),
    onSuccess: () => afterRelease(client, provider, siteId),
  });
}
