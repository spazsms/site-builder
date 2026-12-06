// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import demo from "../../../../templates/demo.json";
import { ConflictError, createMemoryProvider } from "../index";
import { SiteDataRoot, siteKeys, useDraft, useMe, useRefreshDraft, useSaveDraft } from "./index";

const id = demo.site.id;

function setup() {
  const provider = createMemoryProvider([demo]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SiteDataRoot provider={provider} client={client}>
      {children}
    </SiteDataRoot>
  );
  return { provider, client, wrapper };
}

describe("sdk/react hooks", () => {
  it("useDraft loads the document and etag", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useDraft(id), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.doc).toEqual(demo);
    expect(result.current.data?.etag).toBe("1");
  });

  it("useDraft reports an unknown site as an error", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useDraft("site_missing"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("useSaveDraft stores the draft and puts the new etag in the cache", async () => {
    const { provider, wrapper } = setup();
    const { result } = renderHook(() => ({ draft: useDraft(id), save: useSaveDraft(id) }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.draft.isSuccess).toBe(true));
    const { doc, etag } = result.current.draft.data!;
    const edited = { ...doc, site: { ...doc.site, name: "Renamed" } };

    await act(() => result.current.save.mutateAsync({ doc: edited, etag }));

    await waitFor(() => expect(result.current.draft.data).toEqual({ doc: edited, etag: "2" }));
    await expect(provider.getDraft(id)).resolves.toEqual({ doc: edited, etag: "2" });
    // The new etag works for the next save, with no refetch in between.
    await act(() => result.current.save.mutateAsync({ doc, etag: "2" }));
    await waitFor(() => expect(result.current.draft.data?.etag).toBe("3"));
  });

  it("useSaveDraft keeps the cache and surfaces ConflictError for a stale etag", async () => {
    const { client, wrapper } = setup();
    const { result } = renderHook(() => ({ draft: useDraft(id), save: useSaveDraft(id) }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.draft.isSuccess).toBe(true));
    const { doc } = result.current.draft.data!;

    await act(async () => {
      await expect(result.current.save.mutateAsync({ doc, etag: "stale" })).rejects.toBeInstanceOf(
        ConflictError,
      );
    });
    expect(client.getQueryData(siteKeys.draft(id))).toMatchObject({ etag: "1" });
  });

  it("useRefreshDraft puts the server's current draft and etag in the cache", async () => {
    const { provider, client, wrapper } = setup();
    const { result } = renderHook(() => ({ draft: useDraft(id), refresh: useRefreshDraft(id) }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.draft.isSuccess).toBe(true));
    const { doc } = result.current.draft.data!;
    const theirs = { ...doc, site: { ...doc.site, name: "Theirs" } };
    await provider.saveDraft(id, theirs, "1");

    await act(() => result.current.refresh.mutateAsync());

    expect(client.getQueryData(siteKeys.draft(id))).toEqual({ doc: theirs, etag: "2" });
  });

  it("useMe returns the user and role", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ role: "owner" }));
  });

  it("throws a clear error outside <SiteDataRoot>", () => {
    expect(() => renderHook(() => useMe())).toThrow(/SiteDataRoot/);
  });
});
