import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SiteDocument } from "@site-builder/schema";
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
