import type { ServerResponse } from "node:http";

/** Sends an error as Problem Details (RFC 9457). The title is safe to show; it never holds a URL. */
export function sendProblem(
  res: ServerResponse,
  status: number,
  title: string,
  extra: { errors?: { pointer: string; detail: string }[]; headers?: Record<string, string> } = {},
) {
  const { headers, ...body } = extra;
  res.writeHead(status, { "Content-Type": "application/problem+json", ...headers });
  res.end(JSON.stringify({ type: "about:blank", title, status, ...body }));
}

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** A failure the handler turns into a response. */
export class HttpError extends Error {
  readonly status: number;
  readonly errors?: { pointer: string; detail: string }[];

  constructor(status: number, message: string, errors?: { pointer: string; detail: string }[]) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.errors = errors;
  }
}
