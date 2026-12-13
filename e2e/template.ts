// `npm run template -- --adapter=json-file|rest|supabase --site=<id> --template=<id> [--force]`
// Writes a starter template (templates/<id>.json) into the site's draft and uploads its assets
// through the SDK, so the backend's checks and the asset pipeline run. A draft that has sections or
// assets is left alone unless --force. Then publish it from the studio, or run `npm run export`.
// Options: --data=<dir> (json-file; default the studio's apps/studio/.data), --base-url=<url> (rest;
// supabase defaults to the local stack). Sign-in: rest takes SITE_TOKEN (a bearer token); supabase
// takes SITE_EMAIL and SITE_PASSWORD (defaults: the local seed's owner) and SUPABASE_ANON_KEY.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runnerImport } from "vite";
import { listTemplates, SITE } from "./templates.ts";

const ADAPTERS = ["json-file", "rest", "supabase"];
const { values } = parseArgs({
  options: {
    adapter: { type: "string" },
    site: { type: "string", default: SITE },
    template: { type: "string" },
    data: { type: "string" },
    "base-url": { type: "string" },
    force: { type: "boolean", default: false },
  },
});
const fail = (message: string, code = 2): never => {
  console.error(message);
  return process.exit(code);
};
const ids = listTemplates().map(({ id }) => id);
if (!values.adapter || !ADAPTERS.includes(values.adapter) || !values.template) {
  fail(
    `Usage: npm run template -- --adapter=${ADAPTERS.join("|")} --site=<id> --template=<${ids.join("|")}> [--force]`,
  );
}
if (!ids.includes(values.template!))
  fail(`Unknown template ${values.template}. Templates: ${ids.join(", ")}`);

// npm runs this at the repo root; relative paths mean the folder the command was typed in.
const here = (file: string) => path.resolve(process.env.INIT_CWD ?? process.cwd(), file);
let baseUrl = values["base-url"];
let key = process.env.SUPABASE_ANON_KEY;
if (values.adapter === "supabase" && !baseUrl) {
  const status = spawnSync("supabase", ["status", "-o", "json"], {
    cwd: fileURLToPath(new URL("../backends/supabase", import.meta.url)),
    encoding: "utf8",
  });
  if (status.status !== 0)
    fail("Local Supabase is not running: npm run start -w backends/supabase", 1);
  const local = JSON.parse(status.stdout) as { API_URL: string; ANON_KEY: string };
  baseUrl = local.API_URL;
  key = local.ANON_KEY;
}

// Through Vite: Node cannot resolve the workspace packages' extensionless imports.
const { module } = await runnerImport<typeof import("./connect.ts")>(
  fileURLToPath(new URL("connect.ts", import.meta.url)),
  { configFile: false, logLevel: "error" },
);
try {
  const provider = await module.connect({
    adapter: values.adapter as (typeof ADAPTERS)[number],
    data: values.data
      ? here(values.data)
      : fileURLToPath(new URL("../apps/studio/.data", import.meta.url)),
    baseUrl,
    key,
  });
  const result = await module.loadTemplate(provider, {
    siteId: values.site,
    template: values.template!,
    force: values.force,
  });
  process.stdout.write(
    `Loaded ${values.template} into the draft of ${values.site}: ${result.sections} sections, ${result.assets} assets uploaded\n`,
  );
  process.exit(0);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error), 1);
}
