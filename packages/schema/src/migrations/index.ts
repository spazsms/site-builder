import { CURRENT_SCHEMA_VERSION, SiteDocumentSchema, type SiteDocument } from "../site-document";

type RawDocument = Record<string, unknown>;
type Migration = (doc: RawDocument) => RawDocument;

/**
 * MIGRATIONS[n] upgrades a version-n document to version n + 1.
 * To change the schema: bump CURRENT_SCHEMA_VERSION, add MIGRATIONS[old], and add a test.
 */
export const MIGRATIONS: Partial<Record<number, Migration>> = {};

/** Upgrades any supported document to the current version, then validates it. Throws on failure. */
export function migrate(input: unknown): SiteDocument {
  if (typeof input !== "object" || input === null)
    throw new Error("Site document must be an object");
  let doc = input as RawDocument;
  const version = doc.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new Error("Site document has no valid schemaVersion");
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Site document version ${version} is newer than supported (${CURRENT_SCHEMA_VERSION})`,
    );
  }
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`No migration from schemaVersion ${v}`);
    doc = { ...step(doc), schemaVersion: v + 1 };
  }
  return SiteDocumentSchema.parse(doc);
}
