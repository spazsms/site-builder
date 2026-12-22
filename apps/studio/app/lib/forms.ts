import type { Frame, SiteDocument } from "@site-builder/schema";

/** The ids of a frame's forms: a shape that holds a field is a form, and its id is the form's. */
const shapeForms = (frame: Frame | undefined) =>
  (frame?.shapes ?? []).filter((s) => s.items.some((i) => i.type === "field")).map((s) => s.id);

/**
 * The form ids the document's forms send to, each once: the contact forms of the section pages and
 * the shapes with fields on canvas pages and in modals, in page order, modals last.
 */
export function formIdsOf(doc: SiteDocument): string[] {
  const ids = doc.pages.flatMap((page) => [
    ...page.sections
      .filter((section) => section.type === "form.contact")
      // The block's own default when the prop is missing.
      .map((section) =>
        typeof section.props.formId === "string" ? section.props.formId : "contact",
      ),
    ...shapeForms(page.canvas),
  ]);
  return [...new Set([...ids, ...doc.modals.flatMap((modal) => shapeForms(modal.frame))])];
}
