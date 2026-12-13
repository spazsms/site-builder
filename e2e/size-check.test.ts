import { Document, NodeIO } from "@gltf-transform/core";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkExport, formatReport, largestTexture, type SiteDocument } from "./size-check.ts";

/** A PNG header that claims `size` x `size` pixels: enough for a reader of the image's size. */
function png(size: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, size);
  view.setUint32(20, size);
  return bytes;
}

async function glb(options: { texture: number; floats: number }): Promise<Uint8Array> {
  const document = new Document();
  const buffer = document.createBuffer();
  document
    .createAccessor()
    .setType("SCALAR")
    .setArray(new Float32Array(options.floats))
    .setBuffer(buffer);
  document.createTexture().setMimeType("image/png").setImage(png(options.texture));
  return new NodeIO().writeBinary(document);
}

const dirs: string[] = [];
afterEach(() =>
  Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))),
);

/** An export folder: one page, one script, one model. */
async function fixture(options: { script: string; model: Uint8Array }) {
  const dir = await mkdtemp(path.join(tmpdir(), "size-"));
  dirs.push(dir);
  await mkdir(path.join(dir, "assets"));
  await writeFile(
    path.join(dir, "index.html"),
    '<!doctype html><script type="module" src="/assets/entry.js"></script>',
  );
  await writeFile(path.join(dir, "assets/entry.js"), options.script);
  await writeFile(path.join(dir, "assets/model.glb"), options.model);
  return dir;
}

const licensed: SiteDocument = {
  pages: [{ path: "/" }],
  assets: { ast_model: { license: "CC0" } },
};

describe("checkExport", () => {
  it("passes an export within every limit", async () => {
    const dir = await fixture({
      script: "console.log('hello')",
      model: await glb({ texture: 2048, floats: 1000 }),
    });
    const report = await checkExport(dir, licensed);
    expect(report.problems).toEqual([]);
    expect(formatReport(report)).toContain("/assets/model.glb");
  });

  it("fails a 6 MB model, a 4096 px texture, three in the entry, and an asset with no license", async () => {
    const dir = await fixture({
      // Random text does not compress, so this is also over the 200 KB gzip budget.
      script: `new THREE.WebGLRenderer(); "${randomBytes(300 * 1024).toString("base64")}"`,
      model: await glb({ texture: 4096, floats: 1_600_000 }),
    });
    const { problems } = await checkExport(dir, {
      ...licensed,
      assets: { ...licensed.assets, ast_logo: {} },
    });
    expect(problems).toEqual([
      expect.stringContaining("holds three.js"),
      expect.stringContaining("initial JS is"),
      expect.stringContaining("/assets/model.glb is 6250"),
      expect.stringContaining("a texture is 4096 px"),
      "asset ast_logo has no license string",
    ]);
  });
});

describe("largestTexture", () => {
  it("is 0 for a model with no texture and the longest side otherwise", async () => {
    expect(await largestTexture(await new NodeIO().writeBinary(new Document()))).toBe(0);
    expect(await largestTexture(await glb({ texture: 1024, floats: 10 }))).toBe(1024);
  });
});
