import { createServer } from "node:http";
import type { Server } from "node:http";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { createMemoryProvider } from "./memory";
import { createJsonFileProvider, createSiteDataMiddleware } from "./node";
import { ApiError, createRestProvider } from "./index";
import { NotFoundError, ValidationError } from "./errors";
import { optimiseUpload, prepareUpload, UploadError, uploadFile } from "./upload";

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

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const gif = new Uint8Array([...ascii("GIF89a"), 1, 0, 1, 0, 0, 0, 0]);
const mp4 = new Uint8Array([0, 0, 0, 24, ...ascii("ftypisom"), 0, 0, 2, 0, ...ascii("isomiso2")]);
const avif = new Uint8Array([0, 0, 0, 24, ...ascii("ftypavif"), 0, 0, 0, 0, ...ascii("avifmif1")]);
const ebml = (docType: string) =>
  new Uint8Array([
    0x1a,
    0x45,
    0xdf,
    0xa3,
    0x9f,
    0x42,
    0x82,
    docType.length + 128,
    ...ascii(docType),
  ]);
const webm = ebml("webm");
const pdf = new Uint8Array([...ascii("%PDF-1.4\n"), 0x25, 0xe2, 0xe3, 0xcf, 0xd3]);

describe("GIF, video and PDF uploads", () => {
  it("accepts each by its bytes and gives it a kind of its own", () => {
    expect(prepareUpload("loop.gif", "", gif)).toMatchObject({
      kind: "gif",
      contentType: "image/gif",
    });
    expect(prepareUpload("clip.mp4", "video/mp4", mp4)).toMatchObject({
      kind: "video",
      contentType: "video/mp4",
    });
    expect(prepareUpload("clip.webm", "", webm)).toMatchObject({
      kind: "video",
      contentType: "video/webm",
    });
    expect(prepareUpload("Spec Sheet.PDF", "application/pdf", pdf)).toMatchObject({
      kind: "pdf",
      contentType: "application/pdf",
    });
    expect(prepareUpload("Spec Sheet.PDF", "", pdf).key).toMatch(/^[0-9a-f]{8}-spec-sheet\.pdf$/);
    expect(prepareUpload("loop.gif", "", gif).bytes).toBe(gif);
  });

  it("refuses an HTML file named .pdf or .gif with 415", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    for (const [name, type] of [
      ["a.pdf", "application/pdf"],
      ["a.gif", "image/gif"],
      ["a.mp4", "video/mp4"],
      ["a.webm", ""],
    ] as const) {
      expect(() => prepareUpload(name, type, html), name).toThrow(UploadError);
      try {
        prepareUpload(name, type, html);
      } catch (error) {
        expect((error as UploadError).status).toBe(415);
      }
    }
  });

  it("refuses a file that only looks like one, or whose declared type disagrees", () => {
    // Other ISO base media files (AVIF) and other EBML files (Matroska) share the start.
    expect(() => prepareUpload("a.mp4", "", avif)).toThrow(UploadError);
    expect(() => prepareUpload("a.webm", "", ebml("matroska"))).toThrow(UploadError);
    expect(() => prepareUpload("a.pdf", "image/gif", pdf)).toThrow(UploadError);
    expect(() => prepareUpload("a.gif", "application/pdf", gif)).toThrow(UploadError);
  });

  it("stores them as sent: the pipeline is not asked", async () => {
    const seen: string[] = [];
    const optimise = (file: { kind: string; bytes: Uint8Array }) => {
      seen.push(file.kind);
      return Promise.resolve({ bytes: file.bytes, contentType: "x/x" });
    };
    for (const [name, bytes] of [
      ["a.gif", gif],
      ["a.mp4", mp4],
      ["a.webm", webm],
      ["a.pdf", pdf],
    ] as const) {
      const stored = await optimiseUpload(prepareUpload(name, "", bytes), optimise);
      expect(stored.bytes).toBe(bytes);
      expect(stored.originalBytes).toBe(bytes.length);
    }
    expect(seen).toEqual([]);
    await optimiseUpload(prepareUpload("a.png", "", png), optimise);
    expect(seen).toEqual(["image"]);
  });

  it("accepts the real files the canvas fixture uses", async () => {
    const dir = new URL("../../../apps/site/public/assets/", import.meta.url);
    for (const [name, kind] of [
      ["canvas-fixture.gif", "gif"],
      ["canvas-fixture.webm", "video"],
      ["canvas-fixture.pdf", "pdf"],
    ] as const) {
      const bytes = new Uint8Array(await readFile(new URL(name, dir)));
      expect(prepareUpload(name, "", bytes).kind, name).toBe(kind);
    }
  });

  it("refuses a file over 50 MB with 413", () => {
    const big = new Uint8Array(50_000_001);
    big.set(pdf);
    expect(() => prepareUpload("big.pdf", "", big)).toThrow(/50 MB/);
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

describe("uploads through the REST routes", () => {
  let dir: string;
  let server: Server;
  let url: string;
  let rest: ReturnType<typeof createRestProvider>;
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
    rest = createRestProvider({ baseUrl: `${url}/api` });
  });
  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  it("stores the file, answers the asset and lists it", async () => {
    const asset = await uploadFile(rest, id, fileOf(glb, "Kestrel Model.glb", ""));
    expect(asset).toMatchObject({
      kind: "model",
      bytes: glb.length,
      contentType: "model/gltf-binary",
    });
    expect(asset.url).toMatch(/^\/uploads\/[0-9a-f]{8}-kestrel-model\.glb$/);
    const saved = await readdir(join(dir, "uploads"));
    expect(saved).toEqual([asset.url.replace("/uploads/", "")]);
    expect(new Uint8Array(await readFile(join(dir, "uploads", saved[0]!)))).toEqual(glb);
    await expect(rest.listAssets(id)).resolves.toEqual([asset]);
  });

  it("signs a one-time target on this server", async () => {
    const signed = await rest.createUpload(id, {
      name: "a.png",
      contentType: "image/png",
      bytes: png.length,
    });
    expect(signed.url.startsWith(`${url}/api/uploads/${signed.uploadId}?token=`)).toBe(true);
    const wrong = signed.url.replace(/token=\w+/, "token=nope");
    expect((await fetch(wrong, { method: "PUT", body: png })).status).toBe(404);
    await expect(rest.completeUpload(id, signed.uploadId)).rejects.toBeInstanceOf(ApiError);
    await rest.sendUpload(signed, fileOf(png, "a.png"));
    await rest.completeUpload(id, signed.uploadId);
    // Completed uploads are gone: the target and the completion answer 404.
    expect((await fetch(signed.url, { method: "PUT", body: png })).status).toBe(404);
    await expect(rest.completeUpload(id, signed.uploadId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("answers Problem Details: bad type 415, too big 413, bad intent 422, not JSON 415", async () => {
    const svgFail = await uploadFile(rest, id, fileOf(svg, "a.svg", "image/svg+xml")).catch(
      (e: unknown) => e,
    );
    expect(svgFail).toMatchObject({
      status: 415,
      message: expect.stringContaining("SVG") as string,
    });
    const big = new Uint8Array(2000);
    big.set(png);
    const tooBig = await uploadFile(rest, id, fileOf(big, "big.png", "image/png")).catch(
      (e: unknown) => e,
    );
    expect(tooBig).toMatchObject({ status: 413 });
    // Announcing fewer bytes than sent is refused too.
    const signed = await rest.createUpload(id, { name: "a.png", contentType: "", bytes: 2 });
    await expect(rest.sendUpload(signed, fileOf(png, "a.png"))).rejects.toMatchObject({
      status: 413,
    });
    await expect(
      rest.createUpload(id, { name: "", contentType: "", bytes: 0 }),
    ).rejects.toMatchObject({
      status: 422,
    });
    const plain = await fetch(`${url}/api/sites/${id}/uploads`, { method: "POST", body: "{}" });
    expect(plain.status).toBe(415);
    expect(plain.headers.get("content-type")).toContain("application/problem+json");
    await expect(readdir(join(dir, "uploads"))).rejects.toThrow();
  });

  it("is refused for an unknown site and when no folder is configured", async () => {
    await expect(uploadFile(rest, "site_missing", fileOf(png, "a.png"))).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const bare = createJsonFileProvider({ dir, documents: [blank] });
    await expect(uploadFile(bare, id, fileOf(png, "a.png"))).rejects.toMatchObject({ status: 501 });
  });
});

describe("uploads on the memory adapter", () => {
  it("checks the file and names it, keeping no bytes", async () => {
    const memory = createMemoryProvider([blank]);
    const asset = await uploadFile(memory, id, fileOf(png, "a.png"));
    expect(asset).toMatchObject({
      kind: "image",
      url: expect.stringMatching(/^\/uploads\//) as string,
    });
    await expect(memory.listAssets(id)).resolves.toEqual([asset]);
    await expect(uploadFile(memory, id, fileOf(svg, "a.svg"))).rejects.toBeInstanceOf(UploadError);
  });

  it("refuses completing before the file is sent, and a viewer", async () => {
    const memory = createMemoryProvider([blank]);
    const signed = await memory.createUpload(id, { name: "a.png", contentType: "", bytes: 10 });
    await expect(memory.completeUpload(id, signed.uploadId)).rejects.toBeInstanceOf(
      ValidationError,
    );
    const viewer = createMemoryProvider([blank], {
      members: [{ user: { id: "local", name: "Local" }, role: "viewer" }],
    });
    await expect(uploadFile(viewer, id, fileOf(png, "a.png"))).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("optimising uploads", () => {
  const optimise = (bytes: Uint8Array) => () =>
    Promise.resolve({ bytes, contentType: "image/png" });
  const send = async (provider: ReturnType<typeof createMemoryProvider>, file: File) =>
    uploadFile(provider, id, file);

  it("stores what the optimiser returns and records the size as sent", async () => {
    const small = png.slice(0, 4);
    const provider = createMemoryProvider([blank], { optimise: optimise(small) });
    const asset = await send(provider, fileOf(png, "a.png"));
    expect(asset).toMatchObject({ bytes: 4, originalBytes: png.length });
  });

  it("stores the file as sent without an optimiser, and never optimises an SVG", async () => {
    const asset = await send(createMemoryProvider([blank]), fileOf(png, "a.png"));
    expect(asset).toMatchObject({ bytes: png.length, originalBytes: png.length });

    const never = createMemoryProvider([blank], {
      optimise: () => Promise.reject(new Error("must not run")),
    });
    const sanitised = await send(
      never,
      fileOf(
        new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'),
        "a.svg",
      ),
    );
    expect(sanitised.bytes).toBe(sanitised.originalBytes);
  });

  it("answers 415 when the optimiser refuses the file, and 500-class errors pass through", async () => {
    const refuse = createMemoryProvider([blank], {
      optimise: () =>
        Promise.reject(Object.assign(new Error("Not a GLB."), { name: "PipelineError" })),
    });
    await expect(send(refuse, fileOf(png, "a.png"))).rejects.toMatchObject({
      status: 415,
      problem: { title: "Not a GLB." },
    });
    const broken = createMemoryProvider([blank], {
      optimise: () => Promise.reject(new Error("disk")),
    });
    await expect(send(broken, fileOf(png, "a.png"))).rejects.toThrow("disk");
  });
});
