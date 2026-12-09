import type { Page, Section, SiteDocument } from "./site-document";

export interface SectionRef {
  id: string;
  type: string;
}

export interface PageRef {
  id: string;
  path: string;
}

export interface PageChange extends PageRef {
  /** The path the page had when published, when it changed. */
  oldPath?: string;
  seo: boolean;
  sections: {
    added: SectionRef[];
    removed: SectionRef[];
    /** Type or props differ. */
    changed: SectionRef[];
    /** In a different order relative to the sections kept on the page. */
    moved: SectionRef[];
  };
}

export interface SiteDiff {
  /** Nothing differs: publishing would change nothing. */
  empty: boolean;
  /** Name or locale. */
  site: boolean;
  theme: boolean;
  pages: { added: PageRef[]; removed: PageRef[]; changed: PageChange[]; moved: PageRef[] };
  /** Asset ids. */
  assets: { added: string[]; removed: string[]; changed: string[] };
}

/**
 * What publishing `draft` would change on the live site. Pages and sections are matched by id.
 * `published` is null before the first publish: everything in the draft counts as added.
 */
export function diffSites(published: SiteDocument | null, draft: SiteDocument): SiteDiff {
  const oldPages = published?.pages ?? [];
  const oldById = new Map(oldPages.map((page) => [page.id, page]));
  const newIds = new Set(draft.pages.map((page) => page.id));
  const pages: SiteDiff["pages"] = {
    added: draft.pages.filter((page) => !oldById.has(page.id)).map(pageRef),
    removed: oldPages.filter((page) => !newIds.has(page.id)).map(pageRef),
    changed: draft.pages.flatMap((page) => {
      const old = oldById.get(page.id);
      const change = old && diffPage(old, page);
      return change ? [change] : [];
    }),
    moved: moved(oldPages, draft.pages).map(pageRef),
  };
  const oldAssets = published?.assets ?? {};
  const assets: SiteDiff["assets"] = {
    added: Object.keys(draft.assets).filter((id) => !(id in oldAssets)),
    removed: Object.keys(oldAssets).filter((id) => !(id in draft.assets)),
    changed: Object.keys(draft.assets).filter(
      (id) => id in oldAssets && !equal(oldAssets[id], draft.assets[id]),
    ),
  };
  const site =
    !published ||
    published.site.name !== draft.site.name ||
    published.site.locale !== draft.site.locale;
  const theme = !published || !equal(published.theme, draft.theme);
  const empty =
    !site &&
    !theme &&
    Object.values(pages).every((list) => list.length === 0) &&
    Object.values(assets).every((list) => list.length === 0);
  return { empty, site, theme, pages, assets };
}

function diffPage(old: Page, page: Page): PageChange | null {
  const oldById = new Map(old.sections.map((section) => [section.id, section]));
  const newIds = new Set(page.sections.map((section) => section.id));
  const sections: PageChange["sections"] = {
    added: page.sections.filter((s) => !oldById.has(s.id)).map(sectionRef),
    removed: old.sections.filter((s) => !newIds.has(s.id)).map(sectionRef),
    changed: page.sections
      .filter((s) => {
        const before = oldById.get(s.id);
        return before && (before.type !== s.type || !equal(before.props, s.props));
      })
      .map(sectionRef),
    moved: moved(old.sections, page.sections).map(sectionRef),
  };
  const seo = !equal(old.seo, page.seo);
  const pathChanged = old.path !== page.path;
  if (!seo && !pathChanged && Object.values(sections).every((list) => list.length === 0)) {
    return null;
  }
  return { ...pageRef(page), ...(pathChanged && { oldPath: old.path }), seo, sections };
}

/**
 * Items of `after` kept from `before` that changed order: those outside the longest run already in
 * the old order, so moving one item reports that item, not every item it passed.
 */
function moved<T extends { id: string }>(before: T[], after: T[]): T[] {
  const oldIndex = new Map(before.map((item, index) => [item.id, index]));
  const kept = after.filter((item) => oldIndex.has(item.id));
  const order = kept.map((item) => oldIndex.get(item.id)!);
  // Longest increasing subsequence, O(n log n): tails[k] is the index into `order` ending the best run of length k+1.
  const tails: number[] = [];
  const previous: number[] = [];
  order.forEach((value, i) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (order[tails[mid]!]! < value) lo = mid + 1;
      else hi = mid;
    }
    previous[i] = lo > 0 ? tails[lo - 1]! : -1;
    tails[lo] = i;
  });
  const inOrder = new Set<number>();
  for (let i = tails.at(-1) ?? -1; i >= 0; i = previous[i]!) inOrder.add(i);
  return kept.filter((_, i) => !inOrder.has(i));
}

/** Deep equality of JSON values, ignoring key order (a JSONB round trip reorders keys). */
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => equal(item, b[i]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  // An undefined value counts as an absent key, as JSON.stringify drops it.
  const keys = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined);
  const leftKeys = keys(left);
  return (
    leftKeys.length === keys(right).length &&
    leftKeys.every((key) => key in right && equal(left[key], right[key]))
  );
}

const pageRef = (page: Page): PageRef => ({ id: page.id, path: page.path });
const sectionRef = (section: Section): SectionRef => ({ id: section.id, type: section.type });
