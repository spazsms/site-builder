// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import demo from "../../../../templates/demo.json";
import type { SiteDocument } from "@site-builder/schema";
import { ConflictError, createMemoryProvider, ForbiddenError } from "../index";
import type { ProviderOptions } from "../node";
import {
  SiteDataRoot,
  siteKeys,
  useDraft,
  useMe,
  usePublish,
  usePublished,
  useRefreshDraft,
  useRollback,
  useSaveDraft,
  useSubmissions,
  useVersions,
} from "./index";

const id = demo.site.id;

function setup(options?: ProviderOptions) {
  const provider = createMemoryProvider([demo], options);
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

describe("sdk/react publish and history", () => {
  const renamed = (name: string) => ({ ...demo, site: { ...demo.site, name } }) as SiteDocument;
  const renderAll = (wrapper: ReturnType<typeof setup>["wrapper"]) =>
    renderHook(
      () => ({
        draft: useDraft(id),
        published: usePublished(id),
        versions: useVersions(id),
        publish: usePublish(id),
        rollback: useRollback(id),
      }),
      { wrapper },
    );

  it("usePublish publishes the saved draft, refetches published and versions, keeps the open draft", async () => {
    const { provider, wrapper } = setup();
    await provider.saveDraft(id, renamed("Saved"), "1");
    const { result } = renderAll(wrapper);
    await waitFor(() => expect(result.current.versions.isSuccess).toBe(true));
    expect(result.current.published.data?.site.name).toBe(demo.site.name);
    expect(result.current.versions.data).toEqual([]);
    const open = result.current.draft.data;

    const version = await act(() => result.current.publish.mutateAsync("First"));

    await waitFor(() => expect(result.current.published.data?.site.name).toBe("Saved"));
    await waitFor(() => expect(result.current.versions.data).toEqual([version]));
    expect(version.note).toBe("First");
    // Same etag: the cached draft object stays, so the studio sees no unsaved edits.
    expect(result.current.draft.data).toBe(open);
  });

  it("useRollback restores a version and puts the new draft and etag in the cache", async () => {
    const { provider, client, wrapper } = setup();
    await provider.saveDraft(id, renamed("One"), "1");
    const first = await provider.publish(id);
    await provider.saveDraft(id, renamed("Two"), "2");
    await provider.publish(id);
    const { result } = renderAll(wrapper);
    await waitFor(() => expect(result.current.versions.data).toHaveLength(2));

    await act(() => result.current.rollback.mutateAsync(first.id));

    const server = await provider.getDraft(id);
    expect(server.doc.site.name).toBe("One");
    expect(client.getQueryData(siteKeys.draft(id))).toEqual(server);
    await waitFor(() => expect(result.current.published.data?.site.name).toBe("One"));
    await waitFor(() => expect(result.current.versions.data).toHaveLength(3));
    expect(result.current.versions.data?.[0]?.note).toBe(`Rollback to ${first.id}`);
  });

  it("useSubmissions pages newest first and filters by form, for admins only", async () => {
    const admin = { id: "ad", name: "Ad" };
    const { provider, wrapper } = setup({ user: admin, members: [{ user: admin, role: "admin" }] });
    const visitor = provider.as(null);
    for (let n = 1; n <= 60; n++) await visitor.submitForm(id, n % 2 ? "a" : "b", { n });

    const { result } = renderHook(() => ({ all: useSubmissions(id), a: useSubmissions(id, "a") }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.all.isSuccess).toBe(true));
    expect(result.current.all.data?.pages[0]?.items).toHaveLength(50);
    expect(result.current.all.hasNextPage).toBe(true);
    await act(() => result.current.all.fetchNextPage());
    await waitFor(() => expect(result.current.all.data?.pages).toHaveLength(2));
    expect(result.current.all.data?.pages[1]?.items.map((s) => s.data.n)).toEqual(
      Array.from({ length: 10 }, (_, i) => 10 - i),
    );
    expect(result.current.all.hasNextPage).toBe(false);

    await waitFor(() => expect(result.current.a.isSuccess).toBe(true));
    expect(result.current.a.data?.pages[0]?.items.every((s) => s.formId === "a")).toBe(true);
    expect(result.current.a.hasNextPage).toBe(false);
  });

  it("useSubmissions fails with ForbiddenError for an editor", async () => {
    const editor = { id: "ed", name: "Ed" };
    const { wrapper } = setup({ user: editor, members: [{ user: editor, role: "editor" }] });
    const { result } = renderHook(() => useSubmissions(id), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ForbiddenError);
  });

  it("refuses publish and rollback to an editor", async () => {
    const editor = { id: "ed", name: "Ed" };
    const { wrapper } = setup({ user: editor, members: [{ user: editor, role: "editor" }] });
    const { result } = renderAll(wrapper);
    await waitFor(() => expect(result.current.versions.isSuccess).toBe(true));
    await act(async () => {
      await expect(result.current.publish.mutateAsync(undefined)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(result.current.rollback.mutateAsync("v1")).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });
  });
});
