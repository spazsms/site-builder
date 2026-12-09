import { RoleSchema } from "@site-builder/contract";
import type { Role } from "@site-builder/contract";
import { describeConformance } from "./suite";
import {
  devServerTarget,
  jsonFileTarget,
  memoryTarget,
  restTarget,
  supabaseTarget,
} from "./targets";

/**
 * `npm run conformance` sets CONFORMANCE_ADAPTER (and CONFORMANCE_BASE_URL); `npm test` runs the
 * three local targets. A remote REST backend needs a bearer token and a user id per role:
 * CONFORMANCE_TOKEN_<ROLE> and CONFORMANCE_USER_<ROLE>, and CONFORMANCE_SITE_ID.
 */
const adapter = process.env.CONFORMANCE_ADAPTER;
const baseUrl = process.env.CONFORMANCE_BASE_URL;

function perRole(prefix: string) {
  return Object.fromEntries(
    RoleSchema.options.map((role) => {
      const name = `${prefix}_${role.toUpperCase()}`;
      const value = process.env[name];
      if (!value) throw new Error(`Set ${name} to test ${baseUrl}`);
      return [role, value];
    }),
  ) as Record<Role, string>;
}

const formLimit = process.env.CONFORMANCE_FORM_LIMIT
  ? Number(process.env.CONFORMANCE_FORM_LIMIT)
  : undefined;

if (adapter === "supabase") {
  const anonKey = process.env.CONFORMANCE_SUPABASE_KEY;
  if (!baseUrl || !anonKey)
    throw new Error("Set CONFORMANCE_BASE_URL and CONFORMANCE_SUPABASE_KEY");
  describeConformance(
    await supabaseTarget({
      url: baseUrl,
      anonKey,
      siteId: process.env.CONFORMANCE_SITE_ID,
      formLimit: formLimit ?? 10,
      pipeline: process.env.CONFORMANCE_PIPELINE !== "off",
    }),
  );
} else if (adapter === "rest" && baseUrl) {
  describeConformance(
    restTarget({
      baseUrl,
      siteId: process.env.CONFORMANCE_SITE_ID ?? "site_blank",
      tokens: perRole("CONFORMANCE_TOKEN"),
      userIds: perRole("CONFORMANCE_USER"),
      formLimit,
      pipeline: process.env.CONFORMANCE_PIPELINE === "on",
    }),
  );
} else {
  if (!adapter || adapter === "memory") describeConformance(memoryTarget());
  if (!adapter || adapter === "json-file") describeConformance(await jsonFileTarget());
  if (!adapter || adapter === "rest") describeConformance(await devServerTarget());
}
