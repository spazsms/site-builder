// Checks a sent file (type from its bytes, size) and moves it to the public `assets` bucket.
import { ApiError, UploadError, ValidationError } from "@site-builder/sdk";
import { prepareUpload, rpc } from "@site-builder/sdk/supabase";
import { z } from "zod";
import { callerClient, json, publicUrl, serve, serviceClient } from "./http";

const Body = z.object({ siteId: z.string(), uploadId: z.string() });

const Optimised = z.object({
  contentType: z.string(),
  stats: z.object({ bytes: z.number().int(), originalBytes: z.number().int() }),
});

// Under the edge function's wall-clock limit (150 s on the free plan), over the service's own.
const PIPELINE_TIMEOUT_MS = 100_000;

/**
 * Asks the asset pipeline service to read `source` (a signed download URL), optimise it and write
 * the result to `target` (a signed upload URL). Its refusals (a file it cannot read) are 415.
 */
async function optimiseOnService(
  service: { url: string; token: string },
  job: { kind: string; source: string; target: string },
) {
  let res: Response;
  try {
    res = await fetch(`${service.url}/optimise`, {
      method: "POST",
      headers: { Authorization: `Bearer ${service.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(job),
      signal: AbortSignal.timeout(PIPELINE_TIMEOUT_MS),
    });
  } catch (error) {
    console.error("asset pipeline unreachable:", error instanceof Error ? error.name : error);
    throw new ApiError(502, { title: "The asset pipeline is not available." });
  }
  if (res.status === 415 || res.status === 422 || res.status === 413) {
    const problem = (await res.json().catch(() => null)) as { title?: string } | null;
    throw new UploadError(
      res.status === 413 ? 413 : 415,
      problem?.title ?? "The file was refused.",
    );
  }
  const body = Optimised.safeParse(await res.json().catch(() => null));
  if (!res.ok || !body.success) {
    console.error("asset pipeline answered", res.status);
    throw new ApiError(502, { title: "The asset pipeline failed." });
  }
  return body.data;
}

serve(4_096, async (body, req) => {
  const parsed = Body.safeParse(body);
  if (!parsed.success)
    throw new ValidationError([{ pointer: "", detail: "Expected siteId and uploadId" }]);
  const { siteId, uploadId } = parsed.data;
  // The role check (editor) and the pending upload, as the caller.
  const upload = await rpc<{ path: string; name: string; contentType: string; bytes: number }>(
    callerClient(req),
    "begin_complete_upload",
    { site_id: siteId, upload_id: uploadId },
  );
  const service = serviceClient();
  const sent = await service.storage.from("uploads").download(upload.path);
  if (sent.error) {
    throw new ValidationError([{ pointer: "/", detail: "The file has not been sent yet." }]);
  }
  const bytes = new Uint8Array(await sent.data.arrayBuffer());
  // shortcut: a refused or abandoned upload stays in the bucket (and its row until it expires); add a
  // cleanup job when storage use matters.
  if (bytes.length > upload.bytes) throw new UploadError(413, "The file is larger than announced.");
  const file = prepareUpload(upload.name, upload.contentType, bytes);
  const path = `${siteId}/${file.key}`;
  const pipeline = {
    url: Deno.env.get("ASSET_PIPELINE_URL"),
    token: Deno.env.get("ASSET_PIPELINE_TOKEN"),
  };
  let stored: { bytes: number; originalBytes: number; contentType: string } = {
    bytes: file.bytes.length,
    originalBytes: file.bytes.length,
    contentType: file.contentType,
  };
  // GIF, video and PDF are stored as sent, like an SVG: the pipeline only knows models and images.
  const optimised = file.kind === "model" || file.kind === "image";
  if (pipeline.url && pipeline.token && optimised && file.contentType !== "image/svg+xml") {
    // The file is stored as sent only when no pipeline is configured. A configured pipeline that
    // fails fails the upload: nothing unoptimised slips into `assets`.
    const source = await service.storage.from("uploads").createSignedUrl(upload.path, 300);
    const target = await service.storage.from("assets").createSignedUploadUrl(path);
    if (source.error) throw source.error;
    if (target.error) throw target.error;
    const result = await optimiseOnService(
      { url: pipeline.url, token: pipeline.token },
      { kind: file.kind, source: source.data.signedUrl, target: target.data.signedUrl },
    );
    stored = { ...result.stats, contentType: result.contentType };
  } else {
    const uploaded = await service.storage
      .from("assets")
      .upload(path, file.bytes, { contentType: file.contentType });
    if (uploaded.error) throw uploaded.error;
  }
  const url = `${publicUrl()}/storage/v1/object/public/assets/${path}`;
  const asset = await rpc(service, "finish_upload", {
    upload_id: uploadId,
    kind: file.kind,
    path,
    url,
    bytes: stored.bytes,
    original_bytes: stored.originalBytes,
    content_type: stored.contentType,
  });
  await service.storage.from("uploads").remove([upload.path]);
  return json(200, asset);
});
