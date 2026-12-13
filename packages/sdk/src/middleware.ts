import type { IncomingMessage, ServerResponse } from "node:http";
import type { SiteDocument } from "@site-builder/schema";
import type { FormSubmission, User } from "@site-builder/contract";
import { PublishSchema, SetRoleSchema, UploadIntentSchema } from "@site-builder/contract";
import type { z } from "zod";
import type { LocalProvider } from "./core";
import { ApiError, RateLimitError, UnauthorizedError, ValidationError } from "./errors";
import { MAX_UPLOAD_BYTES } from "./upload";

type Next = () => void;

class PayloadTooLarge extends Error {}
class BadRequest extends Error {}
class UnsupportedType extends Error {}

export interface MiddlewareOptions {
  /** Default `/api`. */
  base?: string;
  /** Largest JSON body. Default 5 MB. */
  maxBytes?: number;
  /** Largest file sent to the upload target. Default `MAX_UPLOAD_BYTES`. */
  maxUploadBytes?: number;
  /**
   * Who sent the request, or null when anonymous. Default: the provider's own user (the local
   * owner in development, where there is no sign-in).
   */
  authenticate?: (req: IncomingMessage) => User | null | Promise<User | null>;
  /** Form submissions allowed per client address and site in each window. Default 10 a minute. */
  formLimit?: { max: number; windowMs: number };
  /** Serve `POST {base}/__test/reset`. Only for test servers: anyone may call it. */
  testReset?: boolean;
}

type Route = {
  pattern: RegExp;
  methods: Record<
    string,
    (ctx: {
      req: IncomingMessage;
      res: ServerResponse;
      p: LocalProvider;
      params: string[];
    }) => Promise<void>
  >;
};

/**
 * The REST contract (packages/contract/openapi.yaml) over a local provider, plus the upload target
 * `PUT {base}/uploads/:uploadId?token=...` that its `createUpload` points at. Each request runs as
 * the user `authenticate` returns, so the provider's role checks are the server's. Every error is
 * Problem Details.
 */
export function createSiteDataMiddleware(provider: LocalProvider, options: MiddlewareOptions = {}) {
  const base = options.base ?? "/api";
  const maxBytes = options.maxBytes ?? 5_000_000;
  const maxUploadBytes = options.maxUploadBytes ?? MAX_UPLOAD_BYTES;
  const formLimit = options.formLimit ?? { max: 10, windowMs: 60_000 };
  const hits = new Map<string, { count: number; resetAt: number }>();

  function send(res: ServerResponse, status: number, body?: unknown, etag?: string) {
    res.writeHead(status, {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(etag && { ETag: `"${etag}"` }),
    });
    res.end(body === undefined ? undefined : JSON.stringify(body));
  }

  // Problem Details (RFC 9457).
  function problem(res: ServerResponse, status: number, title: string, extra = {}) {
    res.writeHead(status, {
      "Content-Type": "application/problem+json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify({ type: "about:blank", title, status, ...extra }));
  }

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

  /**
   * Every POST and PUT except the upload target must be application/json. That forces a CORS
   * preflight, which this server never answers, so another website cannot send these requests.
   */
  async function json(req: IncomingMessage): Promise<unknown> {
    if (!req.headers["content-type"]?.startsWith("application/json")) throw new UnsupportedType();
    const text = (await readBody(req, maxBytes)).toString("utf8");
    if (text.trim() === "") return {};
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new BadRequest("Body is not valid JSON");
    }
  }

  function parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    throw new ValidationError(
      result.error.issues.map((i) => ({ pointer: `/${i.path.join("/")}`, detail: i.message })),
    );
  }

  /** A fixed window per client address and site. */
  function limitForms(req: IncomingMessage, siteId: string) {
    const now = Date.now();
    if (hits.size > 10_000) for (const [key, hit] of hits) if (hit.resetAt <= now) hits.delete(key);
    // shortcut: the socket address only; behind a proxy every client shares it. A real backend
    // reads the client address its proxy sets.
    const key = `${req.socket.remoteAddress ?? "?"}|${siteId}`;
    const hit = hits.get(key);
    if (!hit || hit.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + formLimit.windowMs });
      return;
    }
    hit.count += 1;
    if (hit.count > formLimit.max) throw new RateLimitError(Math.ceil((hit.resetAt - now) / 1000));
  }

  const routes: Route[] = [
    {
      pattern: /^\/me$/,
      methods: {
        GET: async ({ res, p }) => {
          const me = await p.me();
          if (!me) throw new UnauthorizedError();
          send(res, 200, me);
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/published$/,
      methods: {
        GET: async ({ res, p, params: [id] }) => send(res, 200, await p.getPublishedSite(id!)),
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/draft$/,
      methods: {
        GET: async ({ res, p, params: [id] }) => {
          const { doc, etag } = await p.getDraft(id!);
          send(res, 200, doc, etag);
        },
        PUT: async ({ req, res, p, params: [id] }) => {
          const ifMatch = req.headers["if-match"];
          if (!ifMatch) return problem(res, 428, "If-Match header required");
          const etag = /^"([^"]+)"$/.exec(ifMatch)?.[1];
          if (!etag) return problem(res, 400, "If-Match must be a quoted etag");
          const saved = await p.saveDraft(id!, (await json(req)) as SiteDocument, etag);
          send(res, 200, {}, saved.etag);
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/publish$/,
      methods: {
        POST: async ({ req, res, p, params: [id] }) => {
          const { note } = parse(PublishSchema, await json(req));
          send(res, 201, await p.publish(id!, note));
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/versions$/,
      methods: {
        GET: async ({ res, p, params: [id] }) => send(res, 200, await p.listVersions(id!)),
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/versions\/([^/]+)\/rollback$/,
      methods: {
        POST: async ({ req, res, p, params: [id, versionId] }) => {
          await json(req);
          send(res, 201, await p.rollback(id!, versionId!));
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/uploads$/,
      methods: {
        POST: async ({ req, res, p, params: [id] }) => {
          send(res, 201, await p.createUpload(id!, parse(UploadIntentSchema, await json(req))));
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/uploads\/([^/]+)\/complete$/,
      methods: {
        POST: async ({ req, res, p, params: [id, uploadId] }) => {
          await json(req);
          send(res, 201, await p.completeUpload(id!, uploadId!));
        },
      },
    },
    {
      // The target `createUpload` signs: the one-time token in the url is the permission.
      pattern: /^\/uploads\/([^/]+)$/,
      methods: {
        PUT: async ({ req, res, params: [uploadId] }) => {
          const token = new URL(req.url ?? "/", "http://localhost").searchParams.get("token") ?? "";
          const body = await readBody(req, maxUploadBytes);
          await provider.receiveUpload(uploadId!, token, new Uint8Array(body));
          send(res, 204);
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/assets$/,
      methods: { GET: async ({ res, p, params: [id] }) => send(res, 200, await p.listAssets(id!)) },
    },
    {
      pattern: /^\/sites\/([^/]+)\/forms\/([^/]+)\/submissions$/,
      methods: {
        POST: async ({ req, res, p, params: [id, formId] }) => {
          limitForms(req, id!);
          await p.submitForm(id!, formId!, (await json(req)) as FormSubmission);
          send(res, 204);
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/forms\/submissions$/,
      methods: {
        GET: async ({ req, res, p, params: [id] }) => {
          const query = new URL(req.url ?? "/", "http://localhost").searchParams;
          send(
            res,
            200,
            await p.listSubmissions(id!, {
              formId: query.get("formId") ?? undefined,
              cursor: query.get("cursor") ?? undefined,
            }),
          );
        },
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/members$/,
      methods: {
        GET: async ({ res, p, params: [id] }) => send(res, 200, await p.listMembers(id!)),
      },
    },
    {
      pattern: /^\/sites\/([^/]+)\/members\/([^/]+)$/,
      methods: {
        PUT: async ({ req, res, p, params: [id, userId] }) => {
          const { role } = parse(SetRoleSchema, await json(req));
          await p.setRole(id!, userId!, role);
          send(res, 204);
        },
      },
    },
    ...(options.testReset
      ? [
          {
            pattern: /^\/__test\/reset$/,
            methods: {
              POST: async ({ res }: { res: ServerResponse }) => {
                hits.clear();
                await provider.reset();
                send(res, 204);
              },
            },
          },
        ]
      : []),
  ];

  async function handle(req: IncomingMessage, res: ServerResponse, path: string) {
    for (const route of routes) {
      const match = route.pattern.exec(path);
      if (!match) continue;
      const run = route.methods[req.method ?? ""];
      if (!run) {
        res.setHeader("Allow", Object.keys(route.methods).join(", "));
        return problem(res, 405, "Method not allowed");
      }
      const user = options.authenticate ? await options.authenticate(req) : undefined;
      const p = user === undefined ? provider : provider.as(user);
      return run({ req, res, p, params: match.slice(1).map(decodeURIComponent) });
    }
    problem(res, 404, "Not found");
  }

  return async (req: IncomingMessage, res: ServerResponse, next: Next) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (!path.startsWith(`${base}/`)) return next();
    try {
      await handle(req, res, path.slice(base.length));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error instanceof RateLimitError && error.retryAfter !== null) {
          res.setHeader("Retry-After", String(error.retryAfter));
        }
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
