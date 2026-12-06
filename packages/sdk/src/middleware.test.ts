import { createServer } from "node:http";
import type { Server } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { createJsonFileProvider, createSiteDataMiddleware } from "./node";

const id = blank.site.id;
let dir: string;
let server: Server;
let url: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sdk-middleware-"));
  const middleware = createSiteDataMiddleware(createJsonFileProvider({ dir, documents: [blank] }), {
    maxBytes: 100_000,
  });
  server = createServer((req, res) => {
    void middleware(req, res, () => {
      res.writeHead(200).end("fallthrough");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  url = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

const draft = `/api/sites/${id}/draft`;
const put = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(url + draft, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("site data middleware", () => {
  it("round trips: GET with an etag, PUT with If-Match, GET again", async () => {
    const first = await fetch(url + draft);
    const etag = first.headers.get("etag")!;
    expect(first.status).toBe(200);
    const doc = (await first.json()) as typeof blank;

    const saved = await put(
      { ...doc, site: { ...doc.site, name: "Edited" } },
      { "If-Match": etag },
    );
    expect(saved.status).toBe(200);
    const next = saved.headers.get("etag")!;
    expect(next).not.toBe(etag);

    const again = await fetch(url + draft);
    expect(again.headers.get("etag")).toBe(next);
    expect(((await again.json()) as typeof blank).site.name).toBe("Edited");
  });

  it("answers a stale etag with 412 Problem Details", async () => {
    const first = await fetch(url + draft);
    const etag = first.headers.get("etag")!;
    const doc = (await first.json()) as typeof blank;
    await put({ ...doc, site: { ...doc.site, name: "Mine" } }, { "If-Match": etag });

    const stale = await put(
      { ...doc, site: { ...doc.site, name: "Theirs" } },
      { "If-Match": etag },
    );
    expect(stale.status).toBe(412);
    expect(stale.headers.get("content-type")).toBe("application/problem+json");
    await expect(stale.json()).resolves.toMatchObject({ status: 412, title: "Draft changed" });
  });

  it("lists field errors for an invalid document with 422", async () => {
    const etag = (await fetch(url + draft)).headers.get("etag")!;
    const res = await put(
      { ...blank, theme: { ...blank.theme, radius: 999 } },
      { "If-Match": etag },
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { errors: { pointer: string }[] };
    expect(body.errors[0]!.pointer).toBe("/theme/radius");
  });

  it("refuses bad requests", async () => {
    const etag = (await fetch(url + draft)).headers.get("etag")!;
    expect((await put(blank)).status).toBe(428);
    expect((await put(blank, { "If-Match": "abc" })).status).toBe(400);
    expect((await put("{", { "If-Match": etag })).status).toBe(400);
    const wrongType = await put(blank, { "If-Match": etag, "Content-Type": "text/plain" });
    expect(wrongType.status).toBe(415);
    const big = await put({ ...blank, pad: "x".repeat(200_000) }, { "If-Match": etag });
    expect(big.status).toBe(413);
    expect((await fetch(url + draft, { method: "DELETE" })).status).toBe(405);
    expect((await fetch(`${url}/api/sites/nope/draft`)).status).toBe(404);
    expect((await fetch(`${url}/api/sites/%E0%A4%A/draft`)).status).toBe(404);
  });

  it("serves me() and ignores paths outside its base", async () => {
    const me = await fetch(`${url}/api/me`);
    await expect(me.json()).resolves.toMatchObject({ role: "owner" });
    await expect((await fetch(`${url}/other`)).text()).resolves.toBe("fallthrough");
  });
});
