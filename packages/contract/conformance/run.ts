// `npm run conformance -- --adapter=memory|json-file|rest|supabase [--base-url=https://host/api]`
// Runs the conformance suite (src/suite.ts) against one target. Without --base-url, `rest` starts
// the dev middleware itself, and `supabase` uses the local stack (`npm run start -w backends/supabase`). A remote backend also needs the CONFORMANCE_TOKEN_<ROLE> and
// CONFORMANCE_USER_<ROLE> variables (see src/conformance.test.ts).
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { adapter: { type: "string" }, "base-url": { type: "string" } },
});
const adapters = ["memory", "json-file", "rest", "supabase"];
if (!values.adapter || !adapters.includes(values.adapter)) {
  console.error(`Usage: npm run conformance -- --adapter=${adapters.join("|")} [--base-url=...]`);
  process.exit(2);
}
if (values["base-url"] && !["rest", "supabase"].includes(values.adapter)) {
  console.error("--base-url needs --adapter=rest or --adapter=supabase");
  process.exit(2);
}
const env: Record<string, string> = {};
if (values.adapter === "supabase" && !process.env.CONFORMANCE_SUPABASE_KEY) {
  // The local stack's url and anon key.
  const status = spawnSync("supabase", ["status", "-o", "json"], {
    cwd: fileURLToPath(new URL("../../../backends/supabase", import.meta.url)),
    encoding: "utf8",
  });
  if (status.status !== 0) {
    console.error("Local Supabase is not running: npm run start -w backends/supabase");
    process.exit(1);
  }
  const local = JSON.parse(status.stdout) as { API_URL: string; ANON_KEY: string };
  env.CONFORMANCE_BASE_URL = local.API_URL;
  env.CONFORMANCE_SUPABASE_KEY = local.ANON_KEY;
}
const result = spawnSync("npx", ["vitest", "run"], {
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env,
    ...env,
    CONFORMANCE_ADAPTER: values.adapter,
    ...(values["base-url"] && { CONFORMANCE_BASE_URL: values["base-url"] }),
  },
});
process.exit(result.status ?? 1);
