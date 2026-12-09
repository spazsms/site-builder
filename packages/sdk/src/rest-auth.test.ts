import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import type { Member } from "@site-builder/contract";
import { afterEach, describe, expect, it } from "vitest";
import blank from "../../../templates/blank.json";
import {
  ApiError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  UploadError,
  ValidationError,
  createMemoryProvider,
  createRestProvider,
  errorFrom,
} from "./index";
import type { RestAuth } from "./index";
import { createSiteDataMiddleware } from "./node";

const id = blank.site.id;

/** A fetch that records each request and answers `reply`. */
function recorder(reply: () => Response = () => Response.json([])) {
  const seen: { url: string; init: RequestInit; headers: Headers }[] = [];
  const fetch: typeof globalThis.fetch = (url, init = {}) => {
    seen.push({
      url: url instanceof Request ? url.url : url.toString(),
      init,
      headers: new Headers(init.headers),
    });
    return Promise.resolve(reply());
  };
  return { seen, fetch };
}

const rest = (auth: RestAuth, f: typeof fetch, readCookie?: (name: string) => string | undefined) =>
  createRestProvider({ baseUrl: "https://api.test/api", auth, fetch: f, readCookie });

describe("rest auth modes", () => {
  it("none sends no credentials", async () => {
    const { seen, fetch } = recorder();
    await rest({ mode: "none" }, fetch).listVersions(id);
    expect(seen[0]!.headers.get("authorization")).toBeNull();
    expect(seen[0]!.init.credentials).toBeUndefined();
  });

  it("bearer reads the token before every request", async () => {
    const { seen, fetch } = recorder();
    let token: string | null = "one";
    const provider = rest({ mode: "bearer", token: () => token }, fetch);
    await provider.listVersions(id);
    token = "two";
    await provider.listAssets(id);
    token = null;
    await provider.listMembers(id);
    expect(seen.map((s) => s.headers.get("authorization"))).toEqual([
      "Bearer one",
      "Bearer two",
      null,
    ]);
  });

  it("header sends a custom header", async () => {
    const { seen, fetch } = recorder();
    await rest(
      { mode: "header", name: "X-Api-Key", value: () => Promise.resolve("k1") },
      fetch,
    ).listAssets(id);
    expect(seen[0]!.headers.get("x-api-key")).toBe("k1");
  });

  it("cookie includes credentials and sends the CSRF cookie back on unsafe methods only", async () => {
    const { seen, fetch } = recorder(() => new Response(null, { status: 204 }));
    const cookies: Record<string, string> = { "XSRF-TOKEN": "abc", csrftoken: "dj" };
    const provider = rest({ mode: "cookie" }, fetch, (name) => cookies[name]);
    await provider.listMembers(id).catch(() => undefined);
    await provider.setRole(id, "u1", "editor");
    expect(seen.map((s) => s.init.credentials)).toEqual(["include", "include"]);
    expect(seen[0]!.headers.get("x-xsrf-token")).toBeNull();
    expect(seen[1]!.headers.get("x-xsrf-token")).toBe("abc");

    const django = rest(
      { mode: "cookie", csrfCookie: "csrftoken", csrfHeader: "X-CSRFToken" },
      fetch,
      (name) => cookies[name],
    );
    await django.submitForm(id, "contact", {});
    expect(seen[2]!.headers.get("x-csrftoken")).toBe("dj");
  });

  it("sends an upload to the signed url without credentials", async () => {
    const { seen, fetch } = recorder(() => new Response(null, { status: 200 }));
    const provider = rest({ mode: "bearer", token: () => "secret" }, fetch);
    const signed = {
      uploadId: "u1",
      url: "https://storage.test/upload?token=t",
      method: "PUT" as const,
      headers: { "Content-Type": "image/png" },
      expiresAt: "2026-12-09T10:00:00Z",
    };
    await provider.sendUpload(signed, new Blob(["x"]));
    expect(seen[0]!.url).toBe(signed.url);
    expect(seen[0]!.headers.get("authorization")).toBeNull();
    expect(seen[0]!.headers.get("content-type")).toBe("image/png");
  });
});

describe("rest error mapping", () => {
  const problem = (status: number, extra = {}) => ({
    type: "about:blank",
    title: `T${status}`,
    status,
    ...extra,
  });
  const cases: [number, new (...args: never[]) => Error][] = [
    [401, UnauthorizedError],
    [403, ForbiddenError],
    [404, NotFoundError],
    [412, ConflictError],
    [413, UploadError],
    [415, UploadError],
    [422, ValidationError],
    [429, RateLimitError],
    [501, UploadError],
    [500, ApiError],
  ];

  it.each(cases)("maps %i", (status, type) => {
    const error = errorFrom(status, problem(status));
    expect(error).toBeInstanceOf(type);
    expect(error).toMatchObject({ status, message: `T${status}` });
  });

  it("keeps 422 field errors and the 429 Retry-After", () => {
    const errors = [{ pointer: "/role", detail: "Bad" }];
    expect(errorFrom(422, problem(422, { errors }))).toMatchObject({ errors });
    expect(errorFrom(429, problem(429), "30")).toMatchObject({ retryAfter: 30 });
    expect(errorFrom(429, problem(429), null)).toMatchObject({ retryAfter: null });
  });

  it("copes with a body that is not Problem Details", () => {
    const error = errorFrom(502, "<html>");
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, problem: null });
  });

  it("answers me() with null on 401 and throws on other failures", async () => {
    const signedOut = recorder(() => Response.json(problem(401), { status: 401 }));
    await expect(rest({ mode: "none" }, signedOut.fetch).me()).resolves.toBeNull();
    const broken = recorder(() => Response.json(problem(500), { status: 500 }));
    await expect(rest({ mode: "none" }, broken.fetch).me()).rejects.toBeInstanceOf(ApiError);
  });
});

describe("rest against the middleware, signed in with bearer tokens", () => {
  const members: Member[] = [
    { user: { id: "ada", name: "Ada" }, role: "owner" },
    { user: { id: "cy", name: "Cy" }, role: "editor" },
  ];
  let server: Server;
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  it("runs every operation of the contract", async () => {
    const provider = createMemoryProvider([blank], { members, uploadTarget: "/api/uploads" });
    const authenticate = (req: IncomingMessage) => {
      const userId = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
      return members.find((m) => m.user.id === userId)?.user ?? null;
    };
    const middleware = createSiteDataMiddleware(provider, { authenticate });
    server = createServer((req, res) => void middleware(req, res, () => res.writeHead(404).end()));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    const as = (user: string) =>
      createRestProvider({ baseUrl, auth: { mode: "bearer", token: () => user } });
    const owner = as("ada");

    await expect(owner.me()).resolves.toEqual(members[0]);
    const { doc, etag } = await owner.getDraft(id);
    await owner.saveDraft(id, { ...doc, site: { ...doc.site, name: "Renamed" } }, etag);
    const first = await owner.publish(id, "Launch");
    expect(first).toMatchObject({ note: "Launch", createdBy: { id: "ada" } });
    expect((await owner.getPublishedSite(id)).site.name).toBe("Renamed");
    await owner.publish(id);
    await expect(owner.listVersions(id)).resolves.toHaveLength(2);
    await expect(owner.rollback(id, first.id)).resolves.toMatchObject({
      note: `Rollback to ${first.id}`,
    });
    await owner.submitForm(id, "contact", { email: "a@b.c" });
    await owner.setRole(id, "cy", "viewer");
    expect((await owner.listMembers(id)).find((m) => m.user.id === "cy")?.role).toBe("viewer");
    await expect(owner.listAssets(id)).resolves.toEqual([]);

    await expect(as("cy").publish(id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(as("nobody").getDraft(id)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(as("nobody").me()).resolves.toBeNull();
    await expect(owner.rollback(id, "nope")).rejects.toBeInstanceOf(NotFoundError);
    await expect(owner.setRole(id, "ada", "viewer")).rejects.toBeInstanceOf(ValidationError);
  });
});
