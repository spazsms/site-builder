import { ApiError, ValidationError } from "@site-builder/sdk";

/**
 * Reads a JSON body, refusing with 413 as soon as it passes `maxBytes` (the declared length, or the
 * bytes actually read when the header is missing or lies). Nothing past the limit is buffered.
 */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const tooLarge = () => new ApiError(413, { title: "The request body is too large." });
  if (Number(req.headers.get("content-length")) > maxBytes) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) throw tooLarge(); // leaving the loop cancels the stream
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ValidationError([{ pointer: "", detail: "Send a JSON body" }]);
  }
}
