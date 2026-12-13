import type { Role } from "./schemas";

/** Who may call an operation: anyone, any signed-in user, or a member with at least this role. */
export type Access = "public" | "signed-in" | Role;

/** The "Role needed" column of the REST contract in docs/PLAN.md, one entry per `SiteDataProvider` method. */
export const ACCESS = {
  getPublishedSite: "public",
  getDraft: "viewer",
  saveDraft: "editor",
  publish: "admin",
  listVersions: "viewer",
  rollback: "admin",
  createUpload: "editor",
  completeUpload: "editor",
  listAssets: "viewer",
  submitForm: "public",
  listSubmissions: "admin",
  me: "signed-in",
  listMembers: "admin",
  setRole: "admin",
} as const satisfies Record<string, Access>;

export type Operation = keyof typeof ACCESS;

const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };

/**
 * Whether a caller may run `operation`. `signedIn` is false for an anonymous caller; `role` is the
 * caller's role on the site, or null when they are not a member.
 */
export function allows(operation: Operation, signedIn: boolean, role: Role | null): boolean {
  const access: Access = ACCESS[operation];
  if (access === "public") return true;
  if (access === "signed-in") return signedIn;
  return signedIn && role !== null && RANK[role] >= RANK[access];
}

/**
 * Whether `actor` may move a member from role `from` to role `to`. Owners may change anyone; admins
 * may change anyone but owners, and may not make an owner. Keeping one owner per site is the
 * backend's check: it needs the member list.
 */
export function mayAssignRole(actor: Role, from: Role, to: Role): boolean {
  if (actor === "owner") return true;
  if (actor === "admin") return from !== "owner" && to !== "owner";
  return false;
}
