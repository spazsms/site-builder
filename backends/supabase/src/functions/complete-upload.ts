// Checks a sent file (type from its bytes, size) and moves it to the public `assets` bucket.
import { UploadError, ValidationError } from "@site-builder/sdk";
import { prepareUpload, rpc } from "@site-builder/sdk/supabase";
import { z } from "zod";
import { callerClient, json, publicUrl, serve, serviceClient } from "./http";

const Body = z.object({ siteId: z.string(), uploadId: z.string() });

serve(async (body, req) => {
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
  const stored = await service.storage
    .from("assets")
    .upload(path, file.bytes, { contentType: file.contentType });
  if (stored.error) throw stored.error;
  const url = `${publicUrl()}/storage/v1/object/public/assets/${path}`;
  const asset = await rpc(service, "finish_upload", {
    upload_id: uploadId,
    kind: file.kind,
    path,
    url,
    bytes: file.bytes.length,
    original_bytes: file.bytes.length,
    content_type: file.contentType,
  });
  await service.storage.from("uploads").remove([upload.path]);
  return json(200, asset);
});
