import type { SiteDocument } from "@site-builder/schema";

/** The form ids the document's contact forms send to, in page order, each once. */
export function formIdsOf(doc: SiteDocument): string[] {
  const ids = doc.pages.flatMap((page) =>
    page.sections
      .filter((section) => section.type === "form.contact")
      // The block's own default when the prop is missing.
      .map((section) =>
        typeof section.props.formId === "string" ? section.props.formId : "contact",
      ),
  );
  return [...new Set(ids)];
}
