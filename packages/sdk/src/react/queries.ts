import { infiniteQueryOptions, QueryClient, queryOptions } from "@tanstack/react-query";
import { ApiError } from "../errors";
import type { SiteDataProvider } from "../provider";

/** Hierarchical keys: invalidate `siteKeys.all`, one site, or one query. */
export const siteKeys = {
  all: ["site"] as const,
  draft: (siteId: string) => [...siteKeys.all, siteId, "draft"] as const,
  me: () => ["me"] as const,
  members: (siteId: string) => [...siteKeys.all, siteId, "members"] as const,
  published: (siteId: string) => [...siteKeys.all, siteId, "published"] as const,
  submissions: (siteId: string, formId?: string) =>
    [...siteKeys.all, siteId, "submissions", formId ?? null] as const,
  versions: (siteId: string) => [...siteKeys.all, siteId, "versions"] as const,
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

/** The live document; compare it with the draft (`diffSites`) before publishing. */
export const publishedOptions = (provider: SiteDataProvider, siteId: string) =>
  queryOptions({
    queryKey: siteKeys.published(siteId),
    queryFn: () => provider.getPublishedSite(siteId),
  });

/** Newest first, without documents. */
export const versionsOptions = (provider: SiteDataProvider, siteId: string) =>
  queryOptions({
    queryKey: siteKeys.versions(siteId),
    queryFn: () => provider.listVersions(siteId),
  });

/** Form submissions, newest first, one page at a time (`fetchNextPage`). Owners and admins only. */
export const submissionsOptions = (provider: SiteDataProvider, siteId: string, formId?: string) =>
  infiniteQueryOptions({
    queryKey: siteKeys.submissions(siteId, formId),
    queryFn: ({ pageParam }) => provider.listSubmissions(siteId, { formId, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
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
