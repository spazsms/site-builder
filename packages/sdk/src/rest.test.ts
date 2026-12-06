import { createServer } from "node:http";
import type { Server } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { ApiError, ConflictError, NotFoundError, createRestProvider } from "./index";
import { createJsonFileProvider, createSiteDataMiddleware } from "./node";

const id = blank.site.id;
let dir: string;
let server: Server;
let rest: ReturnType<typeof createRestProvider>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sdk-rest-"));
  const middleware = createSiteDataMiddleware(createJsonFileProvider({ dir, documents: [blank] }));
  server = createServer((req, res) => {
    void middleware(req, res, () => res.writeHead(404).end());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  rest = createRestProvider({ baseUrl: `http://127.0.0.1:${port}/api` });
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

describe("createRestProvider", () => {
  it("reads the published site and the draft", async () => {
    await expect(rest.getPublishedSite(id)).resolves.toEqual(blank);
    const { doc, etag } = await rest.getDraft(id);
    expect(doc).toEqual(blank);
    expect(etag).toMatch(/^[0-9a-f]{32}$/);
  });

  it("saves a draft and reads it back with the new etag", async () => {
    const first = await rest.getDraft(id);
    const edited = { ...first.doc, site: { ...first.doc.site, name: "Edited" } };
    const { etag } = await rest.saveDraft(id, edited, first.etag);
    await expect(rest.getDraft(id)).resolves.toEqual({ doc: edited, etag });
  });

  it("turns 412 into ConflictError and 404 into NotFoundError", async () => {
    const { doc } = await rest.getDraft(id);
    await expect(rest.saveDraft(id, doc, "stale")).rejects.toBeInstanceOf(ConflictError);
    await expect(rest.getDraft("nope")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("turns other failures into ApiError with the Problem Details", async () => {
    const { doc, etag } = await rest.getDraft(id);
    const error = await rest.saveDraft(id, { ...doc, pages: [] }, etag).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, problem: { title: "Invalid site document" } });
  });

  it("returns the user and role from me(), and null on 401", async () => {
    await expect(rest.me()).resolves.toMatchObject({ role: "owner" });
    const signedOut = createRestProvider({
      baseUrl: "/api",
      fetch: () => Promise.resolve(new Response(null, { status: 401 })),
    });
    await expect(signedOut.me()).resolves.toBeNull();
  });
});
