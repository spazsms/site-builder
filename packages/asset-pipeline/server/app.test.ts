import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { optimiseModel } from "../src/index.ts";
import { createPipelineServer } from "./app.ts";

const TOKEN = "test-token";
const DEMO = new URL("../../../apps/site/public/assets/kestrel.glb", import.meta.url);

/** A stand-in for object storage: GET a file, PUT a result, and a few misbehaving paths. */
function storage() {
  const files = new Map<string, { bytes: Uint8Array; type: string }>();
  const server = createServer((req, res) => {
    const path = req.url ?? "/";
    if (path === "/redirect")
      return void res.writeHead(302, { Location: "http://elsewhere.test/" }).end();
    if (path === "/hang") return;
    if (req.method === "PUT") {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        files.set(path, { bytes: Buffer.concat(chunks), type: req.headers["content-type"] ?? "" });
        res.writeHead(200).end();
      });
      return;
    }
    const file = files.get(path);
    if (!file) return void res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": file.type }).end(file.bytes);
  });
  return { server, files };
}

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve(`127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );

const store = storage();
let host = "";
let pipeline: Server;
let pipelineUrl = "";
let small: Server;
let smallUrl = "";

const post = (body: unknown, token: string | null = TOKEN, url = pipelineUrl) =>
  fetch(`${url}/optimise`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
const problem = async (res: Response) =>
  (await res.json()) as { title: string; status: number; errors?: unknown[] };
const job = (kind: "model" | "image", from: string, to: string) => ({
  kind,
  source: `http://${host}${from}`,
  target: `http://${host}${to}`,
});

beforeAll(async () => {
  host = await listen(store.server);
  pipeline = createPipelineServer({ token: TOKEN, allowedHosts: [host], timeoutMs: 1500 });
  pipelineUrl = `http://${await listen(pipeline)}`;
  small = createPipelineServer({ token: TOKEN, allowedHosts: [host], maxBytes: 1000 });
  smallUrl = `http://${await listen(small)}`;
  store.files.set("/kestrel.glb", {
    bytes: new Uint8Array(await readFile(DEMO)),
    type: "model/gltf-binary",
  });
  store.files.set("/broken.glb", { bytes: new Uint8Array([1, 2, 3]), type: "model/gltf-binary" });
  store.files.set("/photo.png", {
    bytes: new Uint8Array(
      await sharp({ create: { width: 3000, height: 100, channels: 3, background: "#369" } })
        .png()
        .toBuffer(),
    ),
    type: "image/png",
  });
});

afterAll(() => {
  for (const server of [store.server, pipeline, small]) server.close();
});

describe("GET /healthz", () => {
  it("answers without a token", async () => {
    const res = await fetch(`${pipelineUrl}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});

describe("POST /optimise", () => {
  it("refuses a missing or wrong token with 401", async () => {
    for (const token of [null, "wrong"]) {
      const res = await post(job("model", "/kestrel.glb", "/out.glb"), token);
      expect(res.status).toBe(401);
      expect(res.headers.get("content-type")).toBe("application/problem+json");
      expect(res.headers.get("www-authenticate")).toBe("Bearer");
    }
    expect(store.files.has("/out.glb")).toBe(false);
  });

  it("refuses a source or target host that is not allowed with 400", async () => {
    const ok = job("model", "/kestrel.glb", "/out.glb");
    for (const [field, pointer] of [
      ["source", "/source"],
      ["target", "/target"],
    ] as const) {
      for (const bad of [
        "http://169.254.169.254/latest",
        "http://127.0.0.1:1/x",
        "ftp://" + host + "/x",
        "not a url",
        `http://user:pw@${host}/x`,
      ]) {
        const res = await post({ ...ok, [field]: bad });
        expect(res.status, `${field} ${bad}`).toBe(400);
        expect(((await problem(res)).errors as { pointer: string }[])[0]?.pointer).toBe(pointer);
      }
    }
  });

  it("refuses a body that is not valid with 400", async () => {
    expect((await post({ kind: "video", source: "x" })).status).toBe(400);
    const res = await fetch(`${pipelineUrl}/optimise`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: "{",
    });
    expect(res.status).toBe(400);
  });

  it("refuses a file over the limit with 413", async () => {
    const res = await post(job("model", "/kestrel.glb", "/out.glb"), TOKEN, smallUrl);
    expect(res.status).toBe(413);
    expect(store.files.has("/out.glb")).toBe(false);
  });

  it("optimises a model: downloads, uploads the smaller file, returns the stats", async () => {
    const res = await post(job("model", "/kestrel.glb", "/model-out.glb"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      kind: string;
      contentType: string;
      stats: { originalBytes: number; bytes: number };
    };
    const stored = store.files.get("/model-out.glb")!;
    expect(stored.type).toBe("model/gltf-binary");
    expect(body.stats.bytes).toBe(stored.bytes.byteLength);
    expect(body.stats.bytes).toBeLessThan(body.stats.originalBytes);
    // The service does what the library does.
    expect((await optimiseModel(store.files.get("/kestrel.glb")!.bytes)).stats.bytes).toBe(
      body.stats.bytes,
    );
  });

  it("optimises an image", async () => {
    const res = await post(job("image", "/photo.png", "/photo-out.png"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { stats: { width: number } }).stats.width).toBe(2048);
    expect(store.files.get("/photo-out.png")?.type).toBe("image/png");
  });

  it("answers 422 for a file the pipeline refuses and 415 for an unsupported image", async () => {
    expect((await post(job("model", "/broken.glb", "/x.glb"))).status).toBe(422);
    expect((await post(job("image", "/broken.glb", "/x.png"))).status).toBe(422);
    store.files.set("/a.svg", {
      bytes: new TextEncoder().encode(
        "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>",
      ),
      type: "image/svg+xml",
    });
    expect((await post(job("image", "/a.svg", "/x.png"))).status).toBe(415);
  });

  it("answers 502 when the source is missing or redirects, 504 when it hangs", async () => {
    expect((await post(job("model", "/missing.glb", "/x.glb"))).status).toBe(502);
    expect((await post(job("model", "/redirect", "/x.glb"))).status).toBe(502);
    const hung = await post(job("model", "/hang", "/x.glb"));
    expect(hung.status).toBe(504);
  });

  it("answers 404 and 405 for other routes and methods", async () => {
    expect((await fetch(`${pipelineUrl}/nope`)).status).toBe(404);
    expect((await fetch(`${pipelineUrl}/optimise`)).status).toBe(405);
  });
});
