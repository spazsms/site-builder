import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import { ACCESS, RoleSchema, allows } from "@site-builder/contract";
import type { Member, Operation, Role } from "@site-builder/contract";
import { afterEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import { createMemoryProvider } from "./memory";
import type { MiddlewareOptions } from "./middleware";
import { createSiteDataMiddleware } from "./node";

const id = blank.site.id;
const members: Member[] = RoleSchema.options.map((role) => ({
  user: { id: `u-${role}`, name: role },
  role,
}));
/** Test-only sign-in: `Authorization: Bearer <user id>`. */
const authenticate = (req: IncomingMessage) => {
  const userId = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
  return members.find((m) => m.user.id === userId)?.user ?? null;
};

let server: Server;
async function start(options: MiddlewareOptions = {}) {
  const provider = createMemoryProvider([blank], { members, uploadTarget: "/api/uploads" });
  const middleware = createSiteDataMiddleware(provider, { authenticate, ...options });
  server = createServer((req, res) => void middleware(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
}
afterEach(() => new Promise((resolve) => server.close(resolve)));

type Call = { method: string; path: string; body?: unknown; headers?: Record<string, string> };
async function call(api: string, as: Role | null, { method, path, body, headers }: Call) {
  return fetch(api + path, {
    method,
    headers: {
      ...(as && { Authorization: `Bearer u-${as}` }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** One request per contract operation that succeeds for a role that is allowed. */
const site = `/sites/${id}`;
const requests: Record<Operation, (api: string) => Promise<Call>> = {
  getPublishedSite: () => Promise.resolve({ method: "GET", path: `${site}/published` }),
  getDraft: () => Promise.resolve({ method: "GET", path: `${site}/draft` }),
  saveDraft: async (api) => {
    const res = await call(api, "owner", { method: "GET", path: `${site}/draft` });
    return {
      method: "PUT",
      path: `${site}/draft`,
      body: await res.json(),
      headers: { "If-Match": res.headers.get("etag")! },
    };
  },
  publish: () => Promise.resolve({ method: "POST", path: `${site}/publish`, body: {} }),
  listVersions: () => Promise.resolve({ method: "GET", path: `${site}/versions` }),
  rollback: async (api) => {
    const res = await call(api, "owner", { method: "POST", path: `${site}/publish`, body: {} });
    const { id: versionId } = (await res.json()) as { id: string };
    return { method: "POST", path: `${site}/versions/${versionId}/rollback`, body: {} };
  },
  createUpload: () =>
    Promise.resolve({
      method: "POST",
      path: `${site}/uploads`,
      body: { name: "a.png", contentType: "image/png", bytes: 10 },
    }),
  completeUpload: async (api) => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    const res = await call(api, "owner", {
      method: "POST",
      path: `${site}/uploads`,
      body: { name: "a.png", contentType: "image/png", bytes: png.length },
    });
    const signed = (await res.json()) as { uploadId: string; url: string };
    await fetch(new URL(signed.url, api).href, { method: "PUT", body: png });
    return { method: "POST", path: `${site}/uploads/${signed.uploadId}/complete`, body: {} };
  },
  listAssets: () => Promise.resolve({ method: "GET", path: `${site}/assets` }),
  submitForm: () =>
    Promise.resolve({
      method: "POST",
      path: `${site}/forms/contact/submissions`,
      body: { email: "a@b.c" },
    }),
  listSubmissions: () => Promise.resolve({ method: "GET", path: `${site}/forms/submissions` }),
  me: () => Promise.resolve({ method: "GET", path: "/me" }),
  listMembers: () => Promise.resolve({ method: "GET", path: `${site}/members` }),
  setRole: () =>
    Promise.resolve({ method: "PUT", path: `${site}/members/u-viewer`, body: { role: "editor" } }),
};

describe("the middleware's role checks", () => {
  const callers: (Role | null)[] = [null, ...RoleSchema.options];
  const cases = (Object.keys(ACCESS) as Operation[]).flatMap((op) =>
    callers.map((as) => [op, as ?? "anonymous", as] as const),
  );

  it.each(cases)("%s as %s", async (op, _, as) => {
    const api = await start();
    const res = await call(api, as, await requests[op](api));
    const expected = allows(op, as !== null, as) ? [200, 201, 204] : as ? [403] : [401];
    expect(expected, `${res.status} ${await res.clone().text()}`).toContain(res.status);
    if (res.status >= 400) {
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    }
  });
});

describe("the middleware", () => {
  it("answers 401 to a stranger's /me and 403 to a stranger elsewhere", async () => {
    const api = await start({ authenticate: () => ({ id: "eve", name: "Eve" }) });
    expect((await call(api, null, { method: "GET", path: "/me" })).status).toBe(401);
    expect((await call(api, null, { method: "GET", path: `${site}/draft` })).status).toBe(403);
  });

  it("refuses POST and PUT bodies that are not JSON, so another website cannot send them", async () => {
    const api = await start();
    const res = await call(api, "owner", {
      method: "POST",
      path: `${site}/publish`,
      headers: { "Content-Type": "text/plain" },
    });
    expect(res.status).toBe(415);
    expect((await call(api, "owner", { method: "GET", path: `${site}/versions` })).status).toBe(
      200,
    );
    expect(
      await (await call(api, "owner", { method: "GET", path: `${site}/versions` })).json(),
    ).toEqual([]);
  });

  it("answers 422 with field errors, 404 and 405", async () => {
    const api = await start();
    const bad = await call(api, "owner", {
      method: "PUT",
      path: `${site}/members/u-viewer`,
      body: { role: "root" },
    });
    expect(bad.status).toBe(422);
    expect(await bad.json()).toMatchObject({ errors: [{ pointer: "/role" }] });
    expect((await call(api, "owner", { method: "GET", path: "/sites/x/nothing" })).status).toBe(
      404,
    );
    const wrong = await call(api, "owner", { method: "DELETE", path: `${site}/draft` });
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get("allow")).toBe("GET, PUT");
  });

  it("rate-limits form submissions per client with 429 and Retry-After", async () => {
    const api = await start({ formLimit: { max: 2, windowMs: 60_000 } });
    const form = await requests.submitForm(api);
    expect((await call(api, null, form)).status).toBe(204);
    expect((await call(api, null, form)).status).toBe(204);
    const limited = await call(api, null, form);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await limited.json()).toMatchObject({ status: 429 });
  });

  it("serves POST /__test/reset only with testReset, and it restores the seed", async () => {
    let api = await start();
    expect((await call(api, null, { method: "POST", path: "/__test/reset" })).status).toBe(404);
    await new Promise((resolve) => server.close(resolve));

    api = await start({ testReset: true });
    await call(api, "owner", { method: "POST", path: `${site}/publish`, body: {} });
    await call(api, "owner", {
      method: "PUT",
      path: `${site}/members/u-viewer`,
      body: { role: "editor" },
    });
    expect((await call(api, null, { method: "POST", path: "/__test/reset" })).status).toBe(204);
    const versions = await call(api, "owner", { method: "GET", path: `${site}/versions` });
    expect(await versions.json()).toEqual([]);
    const list = (await (
      await call(api, "owner", { method: "GET", path: `${site}/members` })
    ).json()) as Member[];
    expect(list.find((m) => m.user.id === "u-viewer")?.role).toBe("viewer");
  });
});
