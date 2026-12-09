// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { SITE_ID } from "../lib/data";
import { useEditor } from "../lib/editor-store";
import { PosterCapture } from "../lib/poster-capture";
import { AssetPicker } from "./asset-picker";

/** A WebP header is enough for the upload check; the memory provider keeps no bytes. */
const webp = () =>
  new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])], {
    type: "image/webp",
  });

function open(asset: { bytes: number; originalBytes: number; poster?: string }) {
  useEditor.getState().open({
    ...structuredClone(blank),
    assets: { ast_model: { kind: "model", url: "/uploads/kestrel.glb", ...asset } },
  } as never);
}

function card(capture: (() => Promise<Blob | null>) | null = null) {
  const provider = createMemoryProvider([{ ...blank, site: { ...blank.site, id: SITE_ID } }]);
  return render(
    <SiteDataRoot provider={provider} client={createQueryClient()}>
      <TooltipProvider>
        <PosterCapture.Provider value={capture}>
          <AssetPicker
            id="model"
            label="Model file"
            kind="model"
            value="ast_model"
            onChange={() => {}}
            invalid={false}
            describedBy="model-help"
          />
        </PosterCapture.Provider>
      </TooltipProvider>
    </SiteDataRoot>,
  );
}

beforeEach(() => useEditor.getState().setRole("owner"));
afterEach(cleanup);

describe("the model card sizes", () => {
  it("shows both sizes when the pipeline made the file smaller", () => {
    open({ bytes: 1_200_000, originalBytes: 3_400_000 });
    card();
    expect(screen.getByText("3.4 MB → 1.2 MB after optimisation")).toBeDefined();
    expect(screen.getByText("Under the 5 MB budget")).toBeDefined();
  });

  it("shows one size when nothing was compressed", () => {
    open({ bytes: 175_432, originalBytes: 175_432 });
    card();
    expect(screen.getByText("175 KB")).toBeDefined();
    expect(screen.queryByText(/after optimisation/)).toBeNull();
  });

  it("judges the budget by the optimised size, not the upload", () => {
    open({ bytes: 4_000_000, originalBytes: 9_000_000 });
    card();
    expect(screen.getByText("Under the 5 MB budget")).toBeDefined();
    cleanup();
    open({ bytes: 6_000_000, originalBytes: 6_000_000 });
    card();
    expect(screen.getByText("Over the 5 MB budget")).toBeDefined();
  });
});

describe("Use this view as poster", () => {
  const button = () => screen.queryByRole("button", { name: "Use this view as poster" });

  it("uploads the captured view, sets it as the poster in one undo step", async () => {
    open({ bytes: 100, originalBytes: 100 });
    const capture = vi.fn(() => Promise.resolve(webp()));
    card(capture);
    useEditor.temporal.getState().clear();
    fireEvent.click(button()!);
    await waitFor(() =>
      expect(useEditor.getState().doc!.assets.ast_model?.poster).toMatch(/\.webp$/),
    );
    expect(capture).toHaveBeenCalledOnce();

    useEditor.getState().undo();
    expect(useEditor.getState().doc!.assets.ast_model).not.toHaveProperty("poster");
  });

  it("says so when the preview cannot draw the scene, and changes nothing", async () => {
    open({ bytes: 100, originalBytes: 100 });
    card(() => Promise.resolve(null));
    fireEvent.click(button()!);
    expect((await screen.findByRole("alert")).textContent).toContain("Scroll the preview");
    expect(useEditor.getState().doc!.assets.ast_model).not.toHaveProperty("poster");
  });

  it("is not drawn for a viewer, or without a preview to capture from", () => {
    open({ bytes: 100, originalBytes: 100 });
    useEditor.getState().setRole("viewer");
    card(() => Promise.resolve(webp()));
    expect(button()).toBeNull();
    cleanup();
    useEditor.getState().setRole("owner");
    card(null);
    expect(button()).toBeNull();
  });
});
