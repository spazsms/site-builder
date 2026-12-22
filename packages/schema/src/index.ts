import { z } from "zod";
import { SiteDocumentSchema } from "./site-document";

export * from "./canvas";
export * from "./site-document";
export { diffSites } from "./diff";
export type {
  FrameChange,
  ModalChange,
  PageChange,
  PageRef,
  SectionRef,
  ShapeRef,
  SiteDiff,
} from "./diff";
export { isEmptyMedia, isOnFrame, liveSite } from "./live-site";
export { migrate, MIGRATIONS } from "./migrations";

/** JSON Schema of the site document, for the OpenAPI contract and non-JS backends. */
export function siteDocumentJsonSchema() {
  return z.toJSONSchema(SiteDocumentSchema, { target: "openapi-3.0" });
}
