import type { IncomingMessage, ServerResponse } from "node:http";
import type { SiteDocument } from "@site-builder/schema";
import { UploadIntentSchema } from "@site-builder/contract";
import type { LocalProvider } from "./core";
import { ApiError, ValidationError } from "./errors";
import { MAX_UPLOAD_BYTES } from "./upload";

type Next = () => void;

class PayloadTooLarge extends Error {}
class BadRequest extends Error {}
class UnsupportedType extends Error {}

/**
 * Routes of the REST contract (docs/PLAN.md) over a local provider: `GET {base}/sites/:id/published`,
 * `GET/PUT {base}/sites/:id/draft`, `GET {base}/me`, `POST {base}/sites/:id/uploads`,
 * `POST {base}/sites/:id/uploads/:uploadId/complete`, `GET {base}/sites/:id/assets`, and the
 * upload target `PUT {base}/uploads/:uploadId?token=...` that `createUpload` points at.
 */
export function createSiteDataMiddleware(
  provider: LocalProvider,
  options: { base?: string; maxBytes?: number; maxUploadBytes?: number } = {},
) {
  const base = options.base ?? "/api";
  const maxBytes = options.maxBytes ?? 5_000_000;
  const maxUploadBytes = options.maxUploadBytes ?? MAX_UPLOAD_BYTES;

  function send(res: ServerResponse, status: number, type: string, body: unknown, etag?: string) {
    res.writeHead(status, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(etag && { ETag: `"${etag}"` }),
    });
    res.end(JSON.stringify(body));
  }

  // Problem Details (RFC 9457).
  const problem = (res: ServerResponse, status: number, title: string, extra = {}) =>
    send(res, status, "application/problem+json", { type: "about:blank", title, status, ...extra });

  async function readBody(req: IncomingMessage, limit: number) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > limit) throw new PayloadTooLarge();
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  }

  async function readJson(req: IncomingMessage) {
    const body = await readBody(req, maxBytes);
    try {
      return JSON.parse(body.toString("utf8")) as unknown;
    } catch {
      throw new BadRequest("Body is not valid JSON");
    }
  }

  const invalid = (issues: { path: PropertyKey[]; message: string }[]) =>
    new ValidationError(
      issues.map((issue) => ({ pointer: `/${issue.path.join("/")}`, detail: issue.message })),
    );

  /** application/json forces a CORS preflight, so another website cannot send these requests. */
  async function readJsonBody(req: IncomingMessage) {
    if (!req.headers["content-type"]?.startsWith("application/json")) {
      throw new UnsupportedType();
    }
    return readJson(req);
  }

  async function handle(req: IncomingMessage, res: ServerResponse, route: string) {
    if (route === "/me") {
      if (req.method !== "GET") return methodNotAllowed(res, "GET");
      const me = await provider.me();
      return me ? send(res, 200, "application/json", me) : problem(res, 401, "Not signed in");
    }
    const published = /^\/sites\/([^/]+)\/published$/.exec(route);
    if (published) {
      if (req.method !== "GET") return methodNotAllowed(res, "GET");
      const doc = await provider.getPublishedSite(decodeURIComponent(published[1]!));
      return send(res, 200, "application/json", doc);
    }
    const target = /^\/uploads\/([^/]+)$/.exec(route);
    if (target) {
      if (req.method !== "PUT") return methodNotAllowed(res, "PUT");
      const token = new URL(req.url ?? "/", "http://localhost").searchParams.get("token") ?? "";
      const body = await readBody(req, maxUploadBytes);
      await provider.receiveUpload(decodeURIComponent(target[1]!), token, new Uint8Array(body));
      res.writeHead(204, { "Cache-Control": "no-store" }).end();
      return;
    }
    const uploads = /^\/sites\/([^/]+)\/uploads$/.exec(route);
    if (uploads) {
      if (req.method !== "POST") return methodNotAllowed(res, "POST");
      const intent = UploadIntentSchema.safeParse(await readJsonBody(req));
      if (!intent.success) throw invalid(intent.error.issues);
      const signed = await provider.createUpload(decodeURIComponent(uploads[1]!), intent.data);
      return send(res, 201, "application/json", signed);
    }
    const complete = /^\/sites\/([^/]+)\/uploads\/([^/]+)\/complete$/.exec(route);
    if (complete) {
      if (req.method !== "POST") return methodNotAllowed(res, "POST");
      const [siteId, uploadId] = [complete[1]!, complete[2]!].map(decodeURIComponent);
      return send(res, 201, "application/json", await provider.completeUpload(siteId!, uploadId!));
    }
    const assets = /^\/sites\/([^/]+)\/assets$/.exec(route);
    if (assets) {
      if (req.method !== "GET") return methodNotAllowed(res, "GET");
      return send(
        res,
        200,
        "application/json",
        await provider.listAssets(decodeURIComponent(assets[1]!)),
      );
    }
    const match = /^\/sites\/([^/]+)\/draft$/.exec(route);
    if (!match) return problem(res, 404, "Not found");
    const siteId = decodeURIComponent(match[1]!);

    if (req.method === "GET") {
      const { doc, etag } = await provider.getDraft(siteId);
      return send(res, 200, "application/json", doc, etag);
    }
    if (req.method !== "PUT") return methodNotAllowed(res, "GET, PUT");

    const ifMatch = req.headers["if-match"];
    if (!ifMatch) return problem(res, 428, "If-Match header required");
    const etag = /^"([^"]+)"$/.exec(ifMatch)?.[1];
    if (!etag) return problem(res, 400, "If-Match must be a quoted etag");
    // application/json forces a CORS preflight, so another website cannot overwrite the draft.
    if (!req.headers["content-type"]?.startsWith("application/json")) {
      return problem(res, 415, "Content-Type must be application/json");
    }
    const saved = await provider.saveDraft(siteId, (await readJson(req)) as SiteDocument, etag);
    return send(res, 200, "application/json", {}, saved.etag);
  }

  const methodNotAllowed = (res: ServerResponse, allow: string) => {
    res.setHeader("Allow", allow);
    problem(res, 405, "Method not allowed");
  };

  return async (req: IncomingMessage, res: ServerResponse, next: Next) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (!path.startsWith(`${base}/`)) return next();
    try {
      await handle(req, res, path.slice(base.length));
    } catch (error) {
      if (error instanceof ApiError) {
        const { title, ...extra } = error.problem ?? {};
        problem(res, error.status, title ?? error.message, extra);
      } else if (error instanceof PayloadTooLarge) {
        // The rest of the body is never read, so the connection must not be reused.
        res.setHeader("Connection", "close");
        problem(res, 413, "Body too large");
      } else if (error instanceof BadRequest) problem(res, 400, error.message);
      else if (error instanceof UnsupportedType) {
        problem(res, 415, "Content-Type must be application/json");
      } else if (error instanceof URIError) problem(res, 404, "Not found");
      else {
        console.error(error);
        problem(res, 500, "Internal error");
      }
    }
  };
}
