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
