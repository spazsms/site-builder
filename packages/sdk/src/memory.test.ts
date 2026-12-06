import { describe, expect, it } from "vitest";
import demo from "../../../templates/demo.json";
import { ConflictError, createMemoryProvider } from "./index";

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

describe("createMemoryProvider drafts", () => {
  const id = demo.site.id;

  it("starts the draft as a copy of the published site", async () => {
    const { doc } = await createMemoryProvider([demo]).getDraft(id);
    expect(doc).toEqual(demo);
  });

  it("saves a draft and reloads it with the new etag", async () => {
    const provider = createMemoryProvider([demo]);
    const first = await provider.getDraft(id);
    const edited = { ...first.doc, site: { ...first.doc.site, name: "Renamed" } };
    const { etag } = await provider.saveDraft(id, edited, first.etag);
    expect(etag).not.toBe(first.etag);
    await expect(provider.getDraft(id)).resolves.toEqual({ doc: edited, etag });
    await expect(provider.getPublishedSite(id)).resolves.toEqual(demo);
  });

  it("rejects a stale etag and keeps the saved draft", async () => {
    const provider = createMemoryProvider([demo]);
    const first = await provider.getDraft(id);
    const mine = { ...first.doc, site: { ...first.doc.site, name: "Mine" } };
    await provider.saveDraft(id, mine, first.etag);
    const theirs = { ...first.doc, site: { ...first.doc.site, name: "Theirs" } };
    await expect(provider.saveDraft(id, theirs, first.etag)).rejects.toBeInstanceOf(ConflictError);
    expect((await provider.getDraft(id)).doc.site.name).toBe("Mine");
  });

  it("rejects an invalid document and an unknown site", async () => {
    const provider = createMemoryProvider([demo]);
    const { doc, etag } = await provider.getDraft(id);
    await expect(provider.saveDraft(id, { ...doc, pages: "x" } as never, etag)).rejects.toThrow();
    await expect(provider.getDraft("site_missing")).rejects.toThrow(/site_missing/);
  });

  it("returns the local owner from me()", async () => {
    await expect(createMemoryProvider([demo]).me()).resolves.toMatchObject({ role: "owner" });
  });
});
