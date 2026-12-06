import { blockLabels, blocks } from "@site-builder/blocks";
import { thumbnails } from "@site-builder/blocks/thumbnails";
import type { Section, SiteDocument } from "@site-builder/schema";

/** A block the picker can add. */
export interface BlockChoice {
  type: string;
  label: string;
  /** Image URL of the block's demo section. */
  thumbnail: string;
}

/** Every registered block, by display name. */
export const blockChoices: BlockChoice[] = blocks
  .map(({ type }) => ({
    type,
    label: blockLabels[type] ?? type,
    thumbnail: thumbnails[type] ?? "",
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

/** The one place a new section's id is made: unique in the document, readable in a URL or a log. */
export const newSectionId = (type: string) =>
  `${type.replace(/[^a-z]+/g, "-")}-${crypto.randomUUID().slice(0, 8)}`;

/**
 * A new section of `type` with the props its schema yields for empty input, so every default
 * (and nothing else) comes from the block's own Zod schema. Null for a type nothing registers.
 */
export function createSection(type: string, id = newSectionId(type)): Section | null {
  const block = blocks.find((candidate) => candidate.type === type);
  if (!block) return null;
  return { id, type, props: block.schema.parse({}) as Record<string, unknown> };
}

/** Edit for `useEditor().edit`: inserts after `afterId` on the page, or at its end when there is none. */
export function insertSection(
  doc: SiteDocument,
  pageId: string,
  section: Section,
  afterId: string | null,
) {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return;
  const at = page.sections.findIndex((s) => s.id === afterId);
  page.sections.splice(at === -1 ? page.sections.length : at + 1, 0, section);
}

const pageOf = (doc: SiteDocument, pageId: string) => doc.pages.find((p) => p.id === pageId);

/** Edit: moves a section to another place on its page (`to` is the index it ends at). */
export function moveSection(doc: SiteDocument, pageId: string, from: number, to: number) {
  const sections = pageOf(doc, pageId)?.sections;
  if (!sections || !sections[from] || to < 0 || to >= sections.length) return;
  sections.splice(to, 0, ...sections.splice(from, 1));
}

/** Edit: puts a copy of a section, with its own id and its own props, right after it. */
export function duplicateSection(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  copyId: string,
) {
  const sections = pageOf(doc, pageId)?.sections;
  const at = sections?.findIndex((s) => s.id === sectionId) ?? -1;
  if (!sections || at === -1) return;
  // Props are JSON (the schema's `z.unknown()` values came from JSON), so a JSON copy is exact.
  const { type, props } = sections[at]!;
  sections.splice(at + 1, 0, { id: copyId, type, props: structuredClone(props) });
}

/** Edit: removes a section. The editor's undo brings it back. */
export function removeSection(doc: SiteDocument, pageId: string, sectionId: string) {
  const page = pageOf(doc, pageId);
  if (page) page.sections = page.sections.filter((s) => s.id !== sectionId);
}

/** Edit for `useEditor().edit`: replaces a section's props. The inspector has checked them against the block's schema. */
export function setSectionProps(
  doc: SiteDocument,
  pageId: string,
  sectionId: string,
  props: Record<string, unknown>,
) {
  const section = doc.pages
    .find((page) => page.id === pageId)
    ?.sections.find((candidate) => candidate.id === sectionId);
  if (section) section.props = props;
}
