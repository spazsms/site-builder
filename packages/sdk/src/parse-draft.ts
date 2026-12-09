import { SiteDocumentSchema } from "@site-builder/schema";
import type { SiteDocument } from "@site-builder/schema";
import { ValidationError } from "./errors";

/** Validates a draft for `saveDraft`. Throws `ValidationError`, also when the document belongs to another site. */
export function parseDraft(siteId: string, doc: unknown): SiteDocument {
  const parsed = SiteDocumentSchema.safeParse(doc);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      pointer: `/${issue.path.join("/")}`,
      detail: issue.message,
    }));
    throw new ValidationError(errors, "Invalid site document");
  }
  if (parsed.data.site.id !== siteId) {
    throw new ValidationError(
      [
        {
          pointer: "/site/id",
          detail: `Document is for site ${parsed.data.site.id}, not ${siteId}`,
        },
      ],
      "Invalid site document",
    );
  }
  return parsed.data;
}
