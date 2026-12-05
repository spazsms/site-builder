import { describe, expect, it } from "vitest";
import demo from "../../../templates/demo.json";
import { createMemoryProvider } from "./index";

describe("createMemoryProvider", () => {
  it("serves templates/demo.json by site id", async () => {
    const provider = createMemoryProvider([demo]);
    await expect(provider.getPublishedSite(demo.site.id)).resolves.toEqual(demo);
  });

  it("rejects an unknown site id", async () => {
    const provider = createMemoryProvider([demo]);
    await expect(provider.getPublishedSite("site_missing")).rejects.toThrow(/site_missing/);
  });

  it("refuses a document that fails migrate()", () => {
    expect(() => createMemoryProvider([{ ...demo, schemaVersion: 999 }])).toThrow(/newer/);
  });

  it("keeps stored documents unchanged when a caller edits a result", async () => {
    const provider = createMemoryProvider([demo]);
    const first = await provider.getPublishedSite(demo.site.id);
    first.pages[0]!.sections[0]!.props.links = [];
    await expect(provider.getPublishedSite(demo.site.id)).resolves.toEqual(demo);
  });
});
