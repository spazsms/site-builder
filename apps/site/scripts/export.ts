// `npm run export -- --adapter=json-file|rest|supabase --site=<id> --out=<dir>`
// Exports the published site as static files any web server can serve, assets included. Options:
// --data=<dir> (json-file; default the studio's apps/studio/.data), --base-url=<url> (rest; supabase
// defaults to the local stack), SUPABASE_ANON_KEY (supabase, with --base-url).
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runnerImport } from "vite";

const { values } = parseArgs({
  options: {
    adapter: { type: "string" },
    site: { type: "string" },
    out: { type: "string" },
    data: { type: "string" },
    "base-url": { type: "string" },
  },
});
const usage =
  "Usage: npm run export -- --adapter=json-file|rest|supabase --site=<id> --out=<dir> [--data=<dir>] [--base-url=<url>]";
if (!values.adapter || !values.site || !values.out) {
  console.error(usage);
  process.exit(2);
}

// npm runs this in apps/site; relative paths mean the folder the command was typed in.
const here = (file: string) => path.resolve(process.env.INIT_CWD ?? process.cwd(), file);
let baseUrl = values["base-url"];
let key = process.env.SUPABASE_ANON_KEY;
if (values.adapter === "supabase" && !baseUrl) {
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
  baseUrl = local.API_URL;
  key = local.ANON_KEY;
}

// Through Vite: Node cannot resolve the workspace packages' extensionless imports.
const { module } = await runnerImport<typeof import("./export-site")>(
  fileURLToPath(new URL("export-site.ts", import.meta.url)),
  { configFile: false, logLevel: "error" },
);
if (!(module.ADAPTERS as readonly string[]).includes(values.adapter)) {
  console.error(usage);
  process.exit(2);
}
try {
  const result = await module.exportSite({
    adapter: values.adapter as (typeof module.ADAPTERS)[number],
    site: values.site,
    out: here(values.out),
    data: values.data
      ? here(values.data)
      : fileURLToPath(new URL("../../studio/.data", import.meta.url)),
    baseUrl,
    key,
  });
  process.stdout.write(
    `Exported ${result.pages} pages and ${result.files} asset files to ${values.out}\n`,
  );
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
