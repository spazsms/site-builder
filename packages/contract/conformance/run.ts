// `npm run conformance -- --adapter=memory|json-file|rest [--base-url=https://host/api]`
// Runs the conformance suite (src/suite.ts) against one target. Without --base-url, `rest` starts
// the dev middleware itself. A remote backend also needs the CONFORMANCE_TOKEN_<ROLE> and
// CONFORMANCE_USER_<ROLE> variables (see src/conformance.test.ts).
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { adapter: { type: "string" }, "base-url": { type: "string" } },
});
const adapters = ["memory", "json-file", "rest"];
if (!values.adapter || !adapters.includes(values.adapter)) {
  console.error(`Usage: npm run conformance -- --adapter=${adapters.join("|")} [--base-url=...]`);
  process.exit(2);
}
if (values["base-url"] && values.adapter !== "rest") {
  console.error("--base-url needs --adapter=rest");
  process.exit(2);
}
const result = spawnSync("npx", ["vitest", "run"], {
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env,
    CONFORMANCE_ADAPTER: values.adapter,
    ...(values["base-url"] && { CONFORMANCE_BASE_URL: values["base-url"] }),
  },
});
process.exit(result.status ?? 1);
