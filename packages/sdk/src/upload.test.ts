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

  it("refuses a lying name or type, and an empty file", () => {
    expect(() => prepareUpload("a.png", "image/png", svg)).toThrow(UploadError);
    expect(() => prepareUpload("a.glb", "image/png", glb)).toThrow(UploadError);
    expect(() => prepareUpload("a.png", "", new Uint8Array())).toThrow(UploadError);
  });
});

describe("SVG uploads", () => {
  const demo =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g fill="#fff" opacity="0.3"><circle cx="1" cy="2" r="3"/></g><path d="M0 0L5 5"/></svg>';
  const run = (text: string) =>
    new TextDecoder().decode(prepareUpload("a.svg", "image/svg+xml", enc(text)).bytes);
  const enc = (text: string) => new TextEncoder().encode(text);

  it("keeps a plain drawing as it is", () => {
    expect(run(demo)).toBe(demo);
    expect(prepareUpload("far.svg", "", enc(demo))).toMatchObject({ kind: "image" });
    expect(prepareUpload("far.svg", "", enc(demo)).key).toMatch(/-far\.svg$/);
    expect(run(`<?xml version="1.0"?>\n<!-- x -->${demo}`)).toBe(demo);
  });

  it("refuses script, handlers, outside references and tricks", () => {
    const bad = [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:x()"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="#a"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="url(https://evil/x)"/></svg>',
      '<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg"/>',
      '<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<script>]]></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><g>&x;</g></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"/><svg xmlns="http://www.w3.org/2000/svg"/>',
      '<svg xmlns="http://www.w3.org/2000/svg">loose</svg>',
    ];
    for (const text of bad) expect(() => run(text), text).toThrow(UploadError);
  });

  it("drops attributes it does not know (style, class) and keeps the rest", () => {
    expect(run('<svg xmlns="http://www.w3.org/2000/svg" style="x" class="y"><g/></svg>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>',
    );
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
    expect(await bad.json()).toMatchObject({ title: expect.stringContaining("SVG") as string });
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
