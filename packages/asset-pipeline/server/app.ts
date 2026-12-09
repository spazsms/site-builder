import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { z } from "zod";
import { optimiseImage, optimiseModel, PipelineError } from "../src/index.ts";
import { HttpError, sendJson, sendProblem } from "./problem.ts";
import { checkUrl, download, upload, type TransferOptions } from "./transfer.ts";

export interface PipelineServerOptions {
  /** The bearer token callers must send. */
  token: string;
  /** `host[:port]` entries `source` and `target` may point at. */
  allowedHosts: readonly string[];
  /** Largest file read or written, in bytes. Default 50 MB, the contract's upload limit. */
  maxBytes?: number;
  /** Time for one `/optimise` call, download to upload. Default 60 s. */
  timeoutMs?: number;
  /** For tests. */
  fetch?: typeof fetch;
}

const BODY_LIMIT = 8 * 1024;

const RequestSchema = z.object({
  kind: z.enum(["model", "image"]),
  source: z.string().max(4096),
  target: z.string().max(4096),
});

const digest = (value: string) => createHash("sha256").update(value).digest();

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new HttpError(413, "The request body is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "The request is not valid.", [
      { pointer: "", detail: "Expected a JSON body." },
    ]);
  }
}

/** The HTTP service: `POST /optimise` and `GET /healthz`. Errors are Problem Details. */
export function createPipelineServer(options: PipelineServerOptions): Server {
  if (!options.token) throw new Error("The pipeline needs a bearer token.");
  const wanted = digest(options.token);
  const allowedHosts = options.allowedHosts.map((host) => host.toLowerCase());
  const maxBytes = options.maxBytes ?? 50_000_000;
  const timeoutMs = options.timeoutMs ?? 60_000;

  async function optimise(req: IncomingMessage) {
    // Authenticate before reading anything.
    const sent = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
    if (!timingSafeEqual(digest(sent), wanted))
      throw new HttpError(401, "A valid token is required.");

    const parsed = RequestSchema.safeParse(await readBody(req));
    if (!parsed.success) {
      throw new HttpError(
        400,
        "The request is not valid.",
        parsed.error.issues.map((issue) => ({
          pointer: `/${issue.path.join("/")}`,
          detail: issue.message,
        })),
      );
    }
    const { kind } = parsed.data;
    const source = checkUrl(parsed.data.source, "/source", allowedHosts);
    const target = checkUrl(parsed.data.target, "/target", allowedHosts);

    const signal = AbortSignal.timeout(timeoutMs);
    const transfer: TransferOptions = {
      allowedHosts,
      maxBytes,
      signal,
      fetch: options.fetch ?? fetch,
    };
    const work = async () => {
      const original = await download(source, transfer);
      const result =
        kind === "model"
          ? { ...(await optimiseModel(original)), mimeType: "model/gltf-binary" }
          : await optimiseImage(original);
      await upload(target, result.bytes, result.mimeType, transfer);
      return { kind, contentType: result.mimeType, stats: result.stats };
    };
    // The optimiser cannot be cancelled: the caller gets 504 and its result is dropped.
    const timeout = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () =>
        reject(new HttpError(504, "The file took too long to optimise.")),
      );
    });
    return Promise.race([work(), timeout]);
  }

  return createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://pipeline").pathname;
    const handle = async () => {
      if (path === "/healthz") {
        if (req.method !== "GET") throw new HttpError(405, "Use GET.");
        return sendJson(res, 200, { status: "ok" });
      }
      if (path === "/optimise") {
        if (req.method !== "POST") throw new HttpError(405, "Use POST.");
        return sendJson(res, 200, await optimise(req));
      }
      throw new HttpError(404, "Not found.");
    };
    handle().catch((error: unknown) => {
      if (error instanceof HttpError) {
        const headers: Record<string, string> =
          error.status === 401 ? { "WWW-Authenticate": "Bearer" } : {};
        return sendProblem(res, error.status, error.message, { errors: error.errors, headers });
      }
      if (error instanceof PipelineError) {
        return sendProblem(res, error.code === "unsupported" ? 415 : 422, error.message);
      }
      // Never log a URL: signed URLs carry their token in the query.
      console.error("optimise failed:", error instanceof Error ? error.name : "unknown error");
      sendProblem(res, 500, "The file could not be optimised.");
    });
  });
}
