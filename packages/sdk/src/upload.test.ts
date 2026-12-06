import { createServer } from "node:http";
import type { Server } from "node:http";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { createMemoryProvider } from "./memory";
import { createJsonFileProvider, createSiteDataMiddleware } from "./node";
import { createRestProvider } from "./rest";
import { prepareUpload, UploadError } from "./upload";

const id = blank.site.id;
const glb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
const fileOf = (bytes: Uint8Array, name: string, type = "") =>
  new File([bytes as BlobPart], name, { type });

describe("prepareUpload", () => {
  it("names the file from a random id and a slug, with the extension of the detected type", () => {
    const first = prepareUpload("My Drone (final).GLB", "", glb);
    expect(first).toMatchObject({ kind: "model", contentType: "model/gltf-binary" });
    expect(first.key).toMatch(/^[0-9a-f]{8}-my-drone-final\.glb$/);
    expect(prepareUpload("My Drone (final).GLB", "", glb).key).not.toBe(first.key);
    // A name cannot choose the extension or climb out of the folder.
    expect(prepareUpload("../../x.html", "image/png", png).key).toMatch(/^[0-9a-f]{8}-x\.png$/);
  });

  it("refuses SVG, a lying name or type, and an empty file", () => {
    expect(() => prepareUpload("a.svg", "image/svg+xml", svg)).toThrow(UploadError);
    expect(() => prepareUpload("a.png", "image/png", svg)).toThrow(UploadError);
    expect(() => prepareUpload("a.glb", "image/png", glb)).toThrow(UploadError);
    expect(() => prepareUpload("a.png", "", new Uint8Array())).toThrow(UploadError);
  });
});

describe("uploadAsset", () => {
  let dir: string;
  let server: Server;
  let url: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sdk-upload-"));
    const provider = createJsonFileProvider({
      dir,
      documents: [blank],
      uploads: { dir: join(dir, "uploads"), url: "/uploads" },
    });
    const middleware = createSiteDataMiddleware(provider, { maxUploadBytes: 1000 });
    server = createServer((req, res) => void middleware(req, res, () => res.writeHead(404).end()));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  const post = (body: BodyInit, headers: Record<string, string>) =>
    fetch(`${url}/api/sites/${id}/assets`, { method: "POST", headers, body });

  it("stores the file as sent through the REST client and answers its url and size", async () => {
    const rest = createRestProvider({ baseUrl: `${url}/api` });
    const uploaded = await rest.uploadAsset(id, fileOf(glb, "Kestrel Model.glb", ""));
    expect(uploaded).toMatchObject({ kind: "model", bytes: glb.length });
    expect(uploaded.url).toMatch(/^\/uploads\/[0-9a-f]{8}-kestrel-model\.glb$/);
    const saved = await readdir(join(dir, "uploads"));
    expect(saved).toEqual([uploaded.url.replace("/uploads/", "")]);
    expect(new Uint8Array(await readFile(join(dir, "uploads", saved[0]!)))).toEqual(glb);
  });

  it("answers Problem Details for a bad type (415), a missing header (400) and a big file (413)", async () => {
    const bad = await post(svg, { "Content-Type": "image/svg+xml", "X-Filename": "a.svg" });
    expect(bad.status).toBe(415);
    expect(bad.headers.get("content-type")).toContain("application/problem+json");
    expect(await bad.json()).toMatchObject({ title: expect.stringContaining("GLB") as string });
    expect((await post(png, { "Content-Type": "image/png" })).status).toBe(400);
    const big = new Uint8Array(2000);
    big.set(png);
    expect((await post(big, { "Content-Type": "image/png", "X-Filename": "big.png" })).status).toBe(
      413,
    );
    await expect(readdir(join(dir, "uploads"))).rejects.toThrow();
  });

  it("is refused for an unknown site and when no folder is configured", async () => {
    const rest = createRestProvider({ baseUrl: `${url}/api` });
    await expect(rest.uploadAsset("site_missing", fileOf(png, "a.png"))).rejects.toThrow();
    const bare = createJsonFileProvider({ dir, documents: [blank] });
    await expect(bare.uploadAsset(id, fileOf(png, "a.png"))).rejects.toMatchObject({ status: 501 });
  });

  it("the memory adapter checks the file and names it, keeping no bytes", async () => {
    const memory = createMemoryProvider([blank]);
    await expect(memory.uploadAsset(id, fileOf(png, "a.png"))).resolves.toMatchObject({
      kind: "image",
    });
    await expect(memory.uploadAsset(id, fileOf(svg, "a.svg"))).rejects.toBeInstanceOf(UploadError);
  });
});
