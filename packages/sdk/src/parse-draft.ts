import { SiteDocumentSchema } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { ZodError } from "zod";

/** Validates a draft for `saveDraft`. Throws a ZodError, also when the document belongs to another site. */
export function parseDraft(siteId: string, doc: unknown): SiteDocument {
  const parsed = SiteDocumentSchema.parse(doc);
  if (parsed.site.id !== siteId) {
    throw new ZodError([
      {
        code: "custom",
        message: `Document is for site ${parsed.site.id}, not ${siteId}`,
        path: ["site", "id"],
        input: parsed.site.id,
      },
    ]);
  }
  return parsed;
}
