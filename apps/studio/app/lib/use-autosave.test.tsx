// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import { createQueryClient, draftOptions, SiteDataRoot } from "@site-builder/sdk/react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import { useEditor } from "./editor-store";
import { useAutosave } from "./use-autosave";

const id = blank.site.id;
const rename = (name: string) =>
  useEditor.getState().edit((draft) => {
    draft.site.name = name;
  });

async function setup() {
  const provider = createMemoryProvider([blank]);
  const client = createQueryClient();
  await client.prefetchQuery(draftOptions(provider, id));
  useEditor.getState().open(client.getQueryData(draftOptions(provider, id).queryKey)!.doc);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SiteDataRoot provider={provider} client={client}>
      {children}
    </SiteDataRoot>
  );
  const hook = renderHook(() => useAutosave(id, 20), { wrapper });
  return { provider, ...hook };
}

afterEach(cleanup);
beforeEach(() => {
  useEditor.getState().setRole("owner");
  window.onbeforeunload = null;
});

describe("useAutosave", () => {
  it("saves an edit after the delay and then reads saved", async () => {
    const { provider, result } = await setup();
    expect(result.current.status).toBe("saved");
    act(() => rename("Renamed"));
    expect(result.current.status).toBe("unsaved");
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect((await provider.getDraft(id)).doc.site.name).toBe("Renamed");
  });

  it("warns before leaving while edits are unsaved, and not after", async () => {
    const { result } = await setup();
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    act(() => rename("Renamed"));
    expect(leave()).toBe(true);
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(leave()).toBe(false);
  });

  it("shows a conflict for a stale etag and keeps the edits", async () => {
    const { provider, result } = await setup();
    const theirs = (await provider.getDraft(id)).doc;
    await provider.saveDraft(id, { ...theirs, site: { ...theirs.site, name: "Theirs" } }, "1");
    act(() => rename("Mine"));
    await waitFor(() => expect(result.current.status).toBe("conflict"));
    expect(useEditor.getState().doc?.site.name).toBe("Mine");
    expect((await provider.getDraft(id)).doc.site.name).toBe("Theirs");
  });

  it("keepMine saves over their version", async () => {
    const { provider, result } = await setup();
    const theirs = (await provider.getDraft(id)).doc;
    await provider.saveDraft(id, { ...theirs, site: { ...theirs.site, name: "Theirs" } }, "1");
    act(() => rename("Mine"));
    await waitFor(() => expect(result.current.status).toBe("conflict"));
    await act(() => result.current.keepMine());
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect((await provider.getDraft(id)).doc.site.name).toBe("Mine");
  });

  it("reload opens their version and drops my edits", async () => {
    const { provider, result } = await setup();
    const theirs = (await provider.getDraft(id)).doc;
    await provider.saveDraft(id, { ...theirs, site: { ...theirs.site, name: "Theirs" } }, "1");
    act(() => rename("Mine"));
    await waitFor(() => expect(result.current.status).toBe("conflict"));
    await act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(useEditor.getState().doc?.site.name).toBe("Theirs");
  });
});
