// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import { diffSites } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import {
  buttonItem,
  canvasSite,
  imageItem,
  shape,
  textItem,
} from "@site-builder/schema/testing/canvas";
import { ApiError } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { createQueryClient, draftOptions, SiteDataRoot } from "@site-builder/sdk/react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { useEditor } from "../lib/editor-store";
import { useAutosave } from "../lib/use-autosave";
import { describeChecks, describeDiff, PublishDialog } from "./publish-dialog";

const id = blank.site.id;
const named = (name: string) => ({ ...blank, site: { ...blank.site, name } }) as SiteDocument;

function Harness(props: { onOpenChange: (open: boolean) => void; onPublished: () => void }) {
  // A long delay: only the dialog's flush saves.
  const autosave = useAutosave(id, 60_000);
  return (
    <PublishDialog
      open
      siteId={id}
      flush={autosave.flush}
      onOpenChange={props.onOpenChange}
      onPublished={props.onPublished}
    />
  );
}

/** Opens the draft in the editor, runs `before` (edits, other saves), then shows the dialog. */
async function show(
  provider: SiteDataProvider = createMemoryProvider([blank]),
  before: () => unknown = () => {},
) {
  const client = createQueryClient();
  await client.prefetchQuery(draftOptions(provider, id));
  useEditor.getState().open(client.getQueryData(draftOptions(provider, id).queryKey)!.doc);
  await before();
  const onOpenChange = vi.fn();
  const onPublished = vi.fn();
  render(
    <SiteDataRoot provider={provider} client={client}>
      <Harness onOpenChange={onOpenChange} onPublished={onPublished} />
    </SiteDataRoot>,
  );
  return { provider, onOpenChange, onPublished };
}

const rename = (name: string) =>
  act(() =>
    useEditor.getState().edit((draft) => {
      draft.site.name = name;
    }),
  );
const publishButton = () => screen.getByRole("button", { name: "Publish" });

afterEach(cleanup);
beforeEach(() => useEditor.getState().setRole("owner"));

describe("PublishDialog", () => {
  it("saves unsaved edits first, shows the diff and publishes with the note", async () => {
    const { provider, onOpenChange, onPublished } = await show(undefined, () => rename("Renamed"));

    expect(await screen.findByText("Site name or language")).toBeDefined();
    expect((await provider.getDraft(id)).doc.site.name).toBe("Renamed");
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Launch" } });
    fireEvent.click(publishButton());

    await waitFor(() => expect(onPublished).toHaveBeenCalledOnce());
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect((await provider.getPublishedSite(id)).site.name).toBe("Renamed");
    expect((await provider.listVersions(id))[0]?.note).toBe("Launch");
  });

  it("says there is nothing to publish and disables Publish when the diff is empty", async () => {
    await show();
    expect(await screen.findByText(/Nothing to publish/)).toBeDefined();
    expect(publishButton()).toHaveProperty("disabled", true);
  });

  it("shows a server error inline", async () => {
    const provider = createMemoryProvider([blank]);
    await provider.saveDraft(id, named("Changed"), "1");
    const failing: SiteDataProvider = {
      ...provider,
      publish: () => Promise.reject(new ApiError(500, { title: "The server is down" })),
    };
    const { onPublished } = await show(failing);
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The server is down");
    expect(onPublished).not.toHaveBeenCalled();
  });

  it("lists the checks that found something, each with its count, and still publishes", async () => {
    const doc = { ...canvasSite(), site: blank.site };
    doc.pages[0]!.canvas!.shapes.push(
      shape("dead", [buttonItem("a", { type: "none" }), buttonItem("b", { type: "none" })]),
      shape("empty", [imageItem("c", null)]),
      shape("aside", [textItem("d", "Private")], { x: 5000 }),
    );
    doc.modals.push({ id: "spare", name: "Spare", frame: { w: 480, h: 336, shapes: [] } });
    const { onPublished } = await show(createMemoryProvider([blank]), () =>
      act(() =>
        useEditor.getState().edit((draft) => {
          Object.assign(draft, doc);
        }),
      ),
    );
    const checks = await screen.findByRole("region", { name: "Checks" });
    expect(Array.from(checks.querySelectorAll("li"), (li) => li.textContent)).toEqual([
      "2 buttons lead nowhere",
      "1 modal that nothing opens",
      "1 empty item is left out of the site",
      "1 draft is left out of the site",
    ]);
    fireEvent.click(publishButton());
    await waitFor(() => expect(onPublished).toHaveBeenCalledOnce());
  });

  it("says the checks passed for a clean canvas site, and shows none for a v1 site", async () => {
    const clean = await show(createMemoryProvider([blank]), () =>
      act(() =>
        useEditor.getState().edit((draft) => {
          Object.assign(draft, { ...canvasSite(), site: blank.site });
        }),
      ),
    );
    expect(await screen.findByText(/Every button leads somewhere/)).toBeDefined();
    expect(clean.onPublished).not.toHaveBeenCalled();
    cleanup();
    // The blank starter's Home is a canvas page: a v1 site has only section pages.
    const v1 = { ...blank, pages: blank.pages.map((page) => ({ ...page, canvas: undefined })) };
    await show(createMemoryProvider([v1]), () => rename("V1"));
    await screen.findByText("Site name or language");
    expect(screen.queryByRole("region", { name: "Checks" })).toBeNull();
  });

  it("closes on a conflict so the conflict dialog takes over", async () => {
    const provider = createMemoryProvider([blank]);
    const { onOpenChange } = await show(provider, async () => {
      await provider.saveDraft(id, named("Theirs"), "1");
      rename("Mine");
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect((await provider.getPublishedSite(id)).site.name).toBe(blank.site.name);
  });
});

describe("describeDiff", () => {
  it("names sections by their block label, grouped by page", () => {
    const groups = describeDiff({
      empty: false,
      site: false,
      theme: true,
      pages: {
        added: [{ id: "p2", path: "/new" }],
        removed: [],
        moved: [],
        changed: [
          {
            id: "p1",
            path: "/",
            seo: false,
            size: false,
            shapes: { added: [], removed: [], changed: [], moved: [] },
            sections: {
              added: [],
              removed: [],
              changed: [{ id: "s1", type: "content.hero" }],
              moved: [],
            },
          },
        ],
      },
      modals: { added: [], removed: [], changed: [] },
      assets: { added: ["a1"], removed: [], changed: [] },
    });
    expect(groups).toEqual([
      { lines: ["Theme", "Page /new added", "1 media file added"] },
      { title: "Page Home", lines: [expect.stringMatching(/^Changed: (?!content\.hero)/)] },
    ]);
  });

  it("names shapes and modals, and gives one line for a shape that moved", () => {
    const describe = (change: (doc: SiteDocument) => void) => {
      const draft = canvasSite();
      change(draft);
      return describeDiff(diffSites(canvasSite(), draft));
    };
    expect(describe((doc) => (doc.pages[0]!.canvas!.shapes[0]!.x += 24))).toEqual([
      { title: "Page Home", lines: ["Moved: headline"] },
    ]);
    expect(describe((doc) => (doc.modals[0]!.name = "Order"))).toEqual([
      { title: "Modal Order", lines: ["Name changed from Pre-order"] },
    ]);
    expect(describe((doc) => (doc.modals = []))).toEqual([{ lines: ["Modal Pre-order removed"] }]);
  });
});

describe("describeChecks", () => {
  it("is silent when nothing was found, and says one or many", () => {
    expect(describeChecks({ deadButtons: 0, unusedModals: 0, emptyItems: 0, drafts: 0 })).toEqual(
      [],
    );
    expect(describeChecks({ deadButtons: 1, unusedModals: 2, emptyItems: 3, drafts: 1 })).toEqual([
      "1 button leads nowhere",
      "2 modals that nothing opens",
      "3 empty items are left out of the site",
      "1 draft is left out of the site",
    ]);
  });
});
