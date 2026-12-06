import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { ConflictError } from "./index";
import { createJsonFileProvider } from "./node";

const id = blank.site.id;
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sdk-json-file-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const open = () => createJsonFileProvider({ dir, documents: [blank] });
const rename = (
  doc: Awaited<ReturnType<ReturnType<typeof open>["getDraft"]>>["doc"],
  name: string,
) => ({
  ...doc,
  site: { ...doc.site, name },
});

describe("createJsonFileProvider", () => {
  it("starts the draft as the published document", async () => {
    expect((await open().getDraft(id)).doc).toEqual(blank);
  });

  it("saves to disk and a new provider reads the same draft and etag", async () => {
    const first = await open().getDraft(id);
    const { etag } = await open().saveDraft(id, rename(first.doc, "Saved"), first.etag);
    await expect(open().getDraft(id)).resolves.toMatchObject({ etag });
    expect((await open().getDraft(id)).doc.site.name).toBe("Saved");
    const onDisk = JSON.parse(
      await readFile(join(dir, `${id}.draft.json`), "utf8"),
    ) as typeof blank;
    expect(onDisk.site.name).toBe("Saved");
    expect((await open().getPublishedSite(id)).site.name).toBe(blank.site.name);
  });

  it("rejects a stale etag", async () => {
    const provider = open();
    const first = await provider.getDraft(id);
    await provider.saveDraft(id, rename(first.doc, "Mine"), first.etag);
    await expect(
      provider.saveDraft(id, rename(first.doc, "Theirs"), first.etag),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("lets only one of two simultaneous saves win", async () => {
    const provider = open();
    const first = await provider.getDraft(id);
    const results = await Promise.allSettled([
      provider.saveDraft(id, rename(first.doc, "A"), first.etag),
      provider.saveDraft(id, rename(first.doc, "B"), first.etag),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("refuses an invalid document, a document for another site and an unsafe id", async () => {
    const provider = open();
    const { doc, etag } = await provider.getDraft(id);
    await expect(provider.saveDraft(id, { ...doc, pages: [] }, etag)).rejects.toThrow();
    await expect(
      provider.saveDraft(id, { ...doc, site: { ...doc.site, id: "site_other" } }, etag),
    ).rejects.toThrow(/site_other/);
    await expect(provider.getDraft("../../etc/passwd")).rejects.toThrow(/not found/);
  });
});
