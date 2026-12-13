// The size gates for an exported site (`npm run size`), as plain functions so a test can feed them
// a fixture: initial JS, three.js out of the initial files, model and texture limits, licences.
import { ImageUtils, NodeIO } from "@gltf-transform/core";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

export const JS_BUDGET = 200 * 1024;
export const MODEL_BUDGET = 5 * 1024 * 1024;
export const MAX_TEXTURE = 2048;
/** Strings only three.js (and the scene code around it) carries: its renderer and its load-time warning. */
const SCENE_MARKERS = ["WebGLRenderer", "Multiple instances of Three.js"];

export interface Row {
  group: string;
  file: string;
  bytes: number;
  /** Of the limit that applies to this row (the page's JS budget, or the model budget). */
  share: number;
}
export interface Report {
  rows: Row[];
  problems: string[];
}
export interface SiteDocument {
  pages: { path: string }[];
  assets: Record<string, { license?: string | undefined }>;
}

/** The pixel size of the largest texture in a GLB, or null when one has a format we cannot read. */
export async function largestTexture(glb: Uint8Array): Promise<number | null> {
  const { json, resources } = await new NodeIO().binaryToJSON(glb);
  const bin = resources["@glb.bin"];
  let largest = 0;
  for (const image of json.images ?? []) {
    const view = json.bufferViews?.[image.bufferView ?? -1];
    if (!bin || !view || !image.mimeType) return null;
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const size = ImageUtils.getSize(bytes, image.mimeType);
    if (!size) return null;
    largest = Math.max(largest, ...size);
  }
  return largest;
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export async function checkExport(dir: string, doc: SiteDocument): Promise<Report> {
  const rows: Row[] = [];
  const problems: string[] = [];

  for (const page of doc.pages) {
    const html = await readFile(
      path.join(dir, page.path === "/" ? "" : page.path, "index.html"),
      "utf8",
    );
    const files = [...new Set(html.match(/\/assets\/[^"'\s]+\.js/g))];
    let total = 0;
    for (const file of files) {
      const source = await readFile(path.join(dir, file), "utf8");
      const bytes = gzipSync(source).length;
      total += bytes;
      rows.push({ group: `JS of ${page.path}`, file, bytes, share: bytes / JS_BUDGET });
      if (SCENE_MARKERS.some((marker) => source.includes(marker))) {
        problems.push(`${page.path}: ${file} is loaded first and holds three.js or scene code`);
      }
    }
    if (files.length === 0) problems.push(`${page.path}: no script found in the page`);
    if (total > JS_BUDGET) {
      problems.push(`${page.path}: initial JS is ${kb(total)} gzip, over ${kb(JS_BUDGET)}`);
    }
    rows.push({
      group: `JS of ${page.path}`,
      file: "total",
      bytes: total,
      share: total / JS_BUDGET,
    });
  }

  const assets = path.join(dir, "assets");
  for (const name of (await readdir(assets)).filter((file) => file.endsWith(".glb"))) {
    const glb = await readFile(path.join(assets, name));
    rows.push({
      group: "models",
      file: `/assets/${name}`,
      bytes: glb.length,
      share: glb.length / MODEL_BUDGET,
    });
    if (glb.length > MODEL_BUDGET) {
      problems.push(`/assets/${name} is ${kb(glb.length)}, over ${kb(MODEL_BUDGET)}`);
    }
    const texture = await largestTexture(glb);
    if (texture === null) problems.push(`/assets/${name}: cannot read a texture's size`);
    else if (texture > MAX_TEXTURE) {
      problems.push(`/assets/${name}: a texture is ${texture} px, over ${MAX_TEXTURE}`);
    }
  }

  for (const [id, asset] of Object.entries(doc.assets)) {
    if (!asset.license?.trim()) problems.push(`asset ${id} has no license string`);
  }
  return { rows, problems };
}

/** The table `npm run size` prints: file, gzip size (bytes for models), share of the budget. */
export function formatReport({ rows }: Report): string {
  const width = Math.max(...rows.map((row) => row.file.length), 4);
  const lines: string[] = [];
  let group = "";
  for (const row of rows) {
    if (row.group !== group) lines.push(`\n${(group = row.group)}`);
    lines.push(
      `  ${row.file.padEnd(width)}  ${kb(row.bytes).padStart(10)}  ${`${Math.round(row.share * 100)}%`.padStart(5)}`,
    );
  }
  return lines.join("\n");
}
