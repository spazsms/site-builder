// @vitest-environment jsdom
import { createMemoryProvider } from "@site-builder/sdk";
import { createQueryClient, SiteDataRoot } from "@site-builder/sdk/react";
import { TooltipProvider } from "@site-builder/ui/components/tooltip";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { SITE_ID } from "../lib/data";
import { useEditor } from "../lib/editor-store";
import { AssetPicker } from "./asset-picker";
import { MediaLibrary } from "./media-library";

const glb = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
  return bytes;
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const file = (bytes: Uint8Array, name: string) => new File([bytes as BlobPart], name);

function wrap(ui: React.ReactNode) {
  const provider = createMemoryProvider([{ ...blank, site: { ...blank.site, id: SITE_ID } }]);
  return render(
    <SiteDataRoot provider={provider} client={createQueryClient()}>
      <TooltipProvider>{ui}</TooltipProvider>
    </SiteDataRoot>,
  );
}

beforeEach(() => {
  useEditor.getState().setRole("owner");
  useEditor.getState().open({ ...structuredClone(blank), assets: {} } as never);
});
afterEach(cleanup);

describe("MediaLibrary", () => {
  it("uploads a model, shows its size and the budget badge, and adds a poster", async () => {
    wrap(<MediaLibrary open onOpenChange={() => {}} />);
    expect(screen.getByText(/No files yet/)).toBeDefined();

    fireEvent.change(screen.getByLabelText("Upload file"), {
      target: { files: [file(glb(6_000_000), "Big Drone.glb")] },
    });
    await screen.findByText(/model · 6.0 MB/);
    expect(screen.getByText("Over the 5 MB budget")).toBeDefined();
    expect(Object.values(useEditor.getState().doc!.assets)[0]).toMatchObject({
      kind: "model",
      bytes: 6_000_000,
    });

    fireEvent.click(screen.getByRole("button", { name: /Add poster|poster for/ }));
    fireEvent.change(screen.getByLabelText("Upload poster image"), {
      target: { files: [file(png, "poster.png")] },
    });
    await waitFor(() =>
      expect(Object.values(useEditor.getState().doc!.assets)[0]?.poster).toMatch(/\.png$/),
    );
  });

  it("sets a file's licence, and an empty text removes it", async () => {
    wrap(<MediaLibrary open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByLabelText("Upload file"), {
      target: { files: [file(glb(100), "drone.glb")] },
    });
    const field = await screen.findByLabelText(/^Licence for .*drone\.glb$/);
    fireEvent.change(field, { target: { value: "CC0" } });
    expect(Object.values(useEditor.getState().doc!.assets)[0]?.license).toBe("CC0");
    fireEvent.change(field, { target: { value: "" } });
    expect(Object.values(useEditor.getState().doc!.assets)[0]).not.toHaveProperty("license");
  });

  it("shows the server's reason for a refused file and adds nothing", async () => {
    wrap(<MediaLibrary open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByLabelText("Upload file"), {
      target: { files: [file(new TextEncoder().encode("<svg/>"), "x.svg")] },
    });
    expect((await screen.findByRole("alert")).textContent).toContain("GLB");
    expect(Object.keys(useEditor.getState().doc!.assets)).toEqual([]);
  });
});

describe("the picker's words", () => {
  it.each([
    ["video", "Choose a video", /MP4 or WebM/],
    ["pdf", "Choose a PDF", /a PDF file/],
    ["model", "Choose a 3D model", /GLB, glTF, OBJ or USDZ/],
    [["image", "gif"] as const, "Choose an image", /PNG, JPEG, WebP or GIF/],
  ] as const)("say which file a %s slot takes", (kind, title, types) => {
    wrap(<MediaLibrary open onOpenChange={() => {}} onPick={() => {}} kind={kind as never} />);
    const dialog = screen.getByRole("dialog", { name: title });
    expect(within(dialog).getByText(types)).toBeDefined();
  });
});

describe("AssetPicker", () => {
  it("picks an uploaded model from the library and reports its id", async () => {
    const onChange = vi.fn();
    wrap(
      <AssetPicker
        id="a"
        label="Model file"
        kind="model"
        value=""
        onChange={onChange}
        invalid={false}
        describedBy="a-help"
      />,
    );
    expect(screen.getByText("No file chosen")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Choose model file" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Upload file"), {
      target: { files: [file(glb(1000), "kestrel.glb")] },
    });
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Use / }));
    const id = Object.keys(useEditor.getState().doc!.assets)[0];
    expect(onChange).toHaveBeenCalledWith(id);
  });
});
