import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SiteDocument } from "@site-builder/schema";
import { uploadFile } from "../upload";
import { useSiteDataProvider } from "./context";
import { draftOptions, meOptions, siteKeys } from "./queries";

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
