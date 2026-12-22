import { FillResultSchema } from "@site-builder/contract";
import type { FillRequest, FillResult } from "@site-builder/contract";
import { describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json" with { type: "json" };
import { ValidationError } from "./errors";
import { scriptedFill } from "./fill-script";
import { createMemoryProvider } from "./memory";

const request = (prompt: string, over: Partial<FillRequest["shape"]> = {}): FillRequest => ({
  prompt,
  shape: { type: "rect", w: 360, h: 216, items: [], ...over },
  theme: {
    colors: { bg: "#ffffff", ink: "#10131c", accent: "#2a3cff" },
    fonts: { heading: "Geist", body: "Geist" },
    radius: 12,
    motion: "full",
  },
  assets: [{ id: "a1", kind: "model", name: "speaker.glb" }],
});
const filled = { items: [{ type: "text" as const, text: "Hello" }] };
const answer = async (prompt: string, over?: Partial<FillRequest["shape"]>) => {
  const result = await scriptedFill(request(prompt, over), undefined, 0);
  return FillResultSchema.parse(result);
};
const layoutOf = (result: FillResult) => (result.kind === "layout" ? result.layout : result.kind);

describe("scriptedFill", () => {
  it("changes the fill", async () => {
    expect(await answer("make it dark")).toEqual({ kind: "fill", fill: "#10131c" });
    expect(await answer("no background", filled)).toEqual({ kind: "fill", fill: null });
  });

  it("adds a button or a text", async () => {
    expect(await answer("add a button")).toMatchObject({ kind: "add", item: "button" });
    expect(await answer("add some text", filled)).toMatchObject({ kind: "add", item: "text" });
    expect(layoutOf(await answer("Headline with a button"))).toBe("hero");
  });

  it.each([
    ["Gallery that scrolls sideways", "track"],
    ["Cards that stack as you scroll", "stack"],
    ["3D product people can spin", "viewer"],
    ["Product coming apart to show its parts", "parts"],
    ["Colour picker that tints this shape", "colour"],
    ["Sign-up form", "form"],
    ["gallery", "track"],
  ])("%s gives the %s layout", async (prompt, layout) => {
    expect(layoutOf(await answer(prompt))).toBe(layout);
  });

  it("uses a model of the site for a 3D layout", async () => {
    expect(await answer("3d")).toMatchObject({ assetId: "a1" });
  });

  it("guesses for an empty shape, and gives up on a filled or loose one", async () => {
    expect(layoutOf(await answer("surprise me"))).toBe("hero");
    expect(layoutOf(await answer("surprise me", { type: "sphere" }))).toBe("viewer");
    expect(layoutOf(await answer("surprise me", filled))).toBe("unsupported");
    expect(layoutOf(await answer("surprise me", { type: "loose" }))).toBe("unsupported");
  });

  it("fails on demand, and refuses an empty prompt", async () => {
    await expect(answer("demo error")).rejects.toThrow();
    await expect(answer("   ")).rejects.toThrow(ValidationError);
  });

  it("stops when it is cancelled", async () => {
    const stop = new AbortController();
    const pending = scriptedFill(request("gallery"), stop.signal, 60_000);
    stop.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await expect(scriptedFill(request("gallery"), stop.signal, 0)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});

describe("the memory adapter", () => {
  it("answers from the script, to editors and up", async () => {
    const provider = createMemoryProvider([blank]);
    await expect(provider.fillShape!("site_blank", request("make it dark"))).resolves.toEqual({
      kind: "fill",
      fill: "#10131c",
    });
    await expect(provider.as(null).fillShape!("site_blank", request("x"))).rejects.toThrow();
  });
});
