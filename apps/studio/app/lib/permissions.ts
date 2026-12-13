import type { Role } from "@site-builder/sdk";

/**
 * What the studio gates, one name per row group of the matrix in docs/PLAN.md. The server enforces
 * the same rules in Phase 3; here they only decide what the studio hides, disables or refuses.
 */
export type Permission =
  /** Edit copy, images and section settings. */
  | "edit"
  /** Add, remove, reorder and duplicate sections and pages. */
  | "structure"
  /** Upload and replace models and media. */
  | "media"
  /** Change theme, fonts, global settings and SEO. */
  | "site"
  | "publish"
  /** See members and change their roles (within `mayAssignRole`). */
  | "members"
  /** Read form submissions: they hold visitors' personal data. */
  | "submissions";

const ALL: readonly Permission[] = [
  "edit",
  "structure",
  "media",
  "site",
  "publish",
  "members",
  "submissions",
];
const CONTENT: readonly Permission[] = ["edit", "structure", "media"];

const MATRIX: Record<Role, readonly Permission[]> = {
  owner: ALL,
  admin: ALL,
  editor: CONTENT,
  viewer: [],
};

/** Viewing drafts and the preview needs no permission. No role (not signed in) can do nothing. */
export const can = (role: Role | null | undefined, permission: Permission): boolean =>
  role ? MATRIX[role].includes(permission) : false;
