// The wire contract every backend implements (docs/PLAN.md "Backend-ready contract"). No runtime
// dependency on the SDK: `@site-builder/sdk` depends on this package, never the reverse.
export * from "./schemas";
export { ACCESS, allows, mayAssignRole } from "./access";
export type { Access, Operation } from "./access";
export * from "./fill";
