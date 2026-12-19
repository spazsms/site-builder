import { z } from "zod";

export const id = z.string().min(1).max(100);
// No `i` flag: the JSON Schema that the database checks has only the pattern, so a flag is lost there.
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Expected a hex colour like #ff4a3d");
// Only http(s) or root-relative URLs, so a document can never smuggle in javascript: or data: URLs.
export const SafeUrlSchema = z
  .string()
  .regex(/^(https?:\/\/|\/(?!\/))/, "Expected an http(s) or root-relative URL");

/** What a link may start with: http(s), mail, phone or a path on the site (not `//host`). */
export const LINK_PATTERN = /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/;
export const MAX_LINK_LENGTH = 2048;
/** The longest text a block prop may hold; the longest limit any block sets is 3600. */
export const MAX_PROP_TEXT = 10_000;

/** A link address: never `javascript:`, `data:` or any scheme not listed above. */
export const LinkUrlSchema = z
  .string()
  .max(MAX_LINK_LENGTH)
  .regex(LINK_PATTERN, "Expected an http(s), mailto or tel link, or a path such as /specs");
