import { QueryClient, queryOptions } from "@tanstack/react-query";
import { ApiError } from "../errors";
import type { SiteDataProvider } from "../provider";

/** Hierarchical keys: invalidate `siteKeys.all`, one site, or one query. */
export const siteKeys = {
  all: ["site"] as const,
  draft: (siteId: string) => [...siteKeys.all, siteId, "draft"] as const,
  me: () => ["me"] as const,
  members: (siteId: string) => [...siteKeys.all, siteId, "members"] as const,
};

/** Shared by the hooks and by route `clientLoader`s (`queryClient.ensureQueryData(draftOptions(...))`). */
export const draftOptions = (provider: SiteDataProvider, siteId: string) =>
  queryOptions({
    queryKey: siteKeys.draft(siteId),
    queryFn: () => provider.getDraft(siteId),
    // The editor owns the open document; a background refetch must not replace it. A stale etag
    // is caught when saving.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    // The studio tells saved from unsaved by `doc` identity; sharing would swap in older objects.
    structuralSharing: false,
  });

export const meOptions = (provider: SiteDataProvider) =>
  queryOptions({
    queryKey: siteKeys.me(),
    queryFn: () => provider.me(),
    staleTime: 5 * 60_000,
  });

export const membersOptions = (provider: SiteDataProvider, siteId: string) =>
  queryOptions({
    queryKey: siteKeys.members(siteId),
    queryFn: () => provider.listMembers(siteId),
  });

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // A refusal (401, 403, an unknown site) will not change on retry; a server error might.
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
}
