import { HttpError } from "./problem.ts";

export interface TransferOptions {
  /** `host[:port]` entries a source or target URL may point at. Nothing else is fetched. */
  allowedHosts: readonly string[];
  maxBytes: number;
  signal: AbortSignal;
  fetch: typeof fetch;
}

/**
 * Parses a signed URL and checks it against the allowlist (the SSRF guard). The check is on the
 * exact `host[:port]`, so a lookalike host or an IP literal is refused unless it is listed.
 */
export function checkUrl(value: string, pointer: string, allowedHosts: readonly string[]): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, "The request is not valid.", [{ pointer, detail: "Not a URL." }]);
  }
  const allowed =
    (url.protocol === "https:" || url.protocol === "http:") &&
    !url.username &&
    !url.password &&
    allowedHosts.includes(url.host.toLowerCase());
  if (!allowed) {
    throw new HttpError(400, "The request is not valid.", [
      { pointer, detail: "This host is not allowed." },
    ]);
  }
  return url;
}

/** Reads a response body, stopping with 413 as soon as it passes `maxBytes`. */
async function readLimited(res: Response, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new HttpError(413, `The file is larger than ${maxBytes} bytes.`);
  if (Number(res.headers.get("content-length")) > maxBytes) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Redirects are refused: a signed URL that redirects could lead off the allowlist. */
export async function download(url: URL, options: TransferOptions): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await options.fetch(url, { redirect: "error", signal: options.signal });
  } catch {
    if (options.signal.aborted) throw new HttpError(504, "The source took too long to download.");
    throw new HttpError(502, "The source could not be downloaded.");
  }
  if (!res.ok) throw new HttpError(502, `The source answered ${res.status}.`);
  return readLimited(res, options.maxBytes);
}

export async function upload(
  url: URL,
  bytes: Uint8Array,
  contentType: string,
  options: TransferOptions,
) {
  let res: Response;
  try {
    res = await options.fetch(url, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: bytes as BodyInit,
      redirect: "error",
      signal: options.signal,
    });
  } catch {
    if (options.signal.aborted) throw new HttpError(504, "The result took too long to upload.");
    throw new HttpError(502, "The result could not be uploaded.");
  }
  if (!res.ok) throw new HttpError(502, `The target answered ${res.status}.`);
}
