import { PageSchema, type SiteDocument } from "@site-builder/schema";

/** Why `path` cannot be a page's path, or null when it can. `pageId` is the page being edited, if any. */
export function pathError(doc: SiteDocument, path: string, pageId?: string): string | null {
  const parsed = PageSchema.shape.path.safeParse(path);
  if (!parsed.success) return "Use lowercase letters, digits and hyphens, like / or /specs.";
  if (doc.pages.some((page) => page.id !== pageId && page.path === path)) {
    return "Another page already uses this path.";
  }
  return null;
}

/** Why `name` cannot be a page's name (its SEO title), or null when it can. */
export function nameError(name: string): string | null {
  const parsed = PageSchema.shape.seo.shape.title.safeParse(name);
  return parsed.success ? null : "Give the page a name of 1 to 70 characters.";
}

/** The one place a new page's id is made. */
export const newPageId = () => `page_${crypto.randomUUID().slice(0, 8)}`;

/** Edits for `useEditor().edit`: each assumes the caller checked the name and path first. */
export const addPage = (doc: SiteDocument, page: { id: string; name: string; path: string }) => {
  doc.pages.push({
    id: page.id,
    path: page.path,
    seo: { title: page.name, description: "" },
    sections: [],
  });
};

export const updatePage = (
  doc: SiteDocument,
  pageId: string,
  change: { name: string; path: string },
) => {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return;
  page.seo.title = change.name;
  page.path = change.path;
};

/** A document keeps at least one page, so the last one stays. */
export const removePage = (doc: SiteDocument, pageId: string) => {
  if (doc.pages.length > 1) doc.pages = doc.pages.filter((p) => p.id !== pageId);
};
