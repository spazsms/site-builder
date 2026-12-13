// Stores a form submission from anyone, at most FORM_LIMIT_MAX per client and site every
// FORM_LIMIT_WINDOW_SECONDS (default 10 a minute).
import { FormSubmissionSchema, HONEYPOT_FIELD, IdSchema } from "@site-builder/contract";
import { RateLimitError, ValidationError } from "@site-builder/sdk";
import { rpc } from "@site-builder/sdk/supabase";
import { z } from "zod";
import { noContent, serve, serviceClient } from "./http";

const Body = z.object({ siteId: z.string(), formId: IdSchema, data: FormSubmissionSchema });
const max = Number(Deno.env.get("FORM_LIMIT_MAX") ?? 10);
const windowSeconds = Number(Deno.env.get("FORM_LIMIT_WINDOW_SECONDS") ?? 60);

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}

// 50 fields of 5000 characters (the contract's most) is about 260 KB.
serve(300_000, async (body, req) => {
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues.map((issue) => ({
        // The contract's pointers: the form id is `/formId`, fields are relative to the body.
        pointer: `/${(issue.path[0] === "data" ? issue.path.slice(1) : issue.path).join("/")}`,
        detail: issue.message,
      })),
    );
  }
  const { siteId, formId, data } = parsed.data;
  const { [HONEYPOT_FIELD]: trap, ...fields } = data;
  if (trap !== undefined && trap !== "") return noContent();
  // The platform's proxy puts the client's address first. Only its hash is stored.
  const address = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const wait = await rpc<number | null>(serviceClient(), "record_submission", {
    site_id: siteId,
    form_id: formId,
    data: fields,
    client_key: await sha256(`${address}|${siteId}`),
    max,
    window_seconds: windowSeconds,
  });
  if (wait !== null) throw new RateLimitError(wait);
  return noContent();
});
