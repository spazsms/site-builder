import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("..", import.meta.url).pathname;
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });

/** Settings the code reads that no `.env.example` documents, on purpose. */
const UNDOCUMENTED = new Set([
  // Set by the platform: Supabase for the edge functions, Node and npm for the scripts.
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "INIT_CWD",
  // Test and tooling switches (e2e, conformance, lighthouse), not settings of the product.
  "SITE_EXPORT",
  "SITE_DOCUMENT",
  "SITE_BUILD_DIR",
  "STUDIO_DATA_DIR",
  "SCHEMA_MIGRATION",
  "CHROME_PATH",
]);

const sources = git(
  "ls-files",
  "--cached",
  "--others",
  "--exclude-standard",
  "*.ts",
  "*.tsx",
  "*.js",
)
  .split("\n")
  .filter(
    (file) =>
      file &&
      !/(^|\/)(e2e|docs)\/|\.test\.|\/conformance\/|\/supabase\/functions\//.test(file) &&
      !file.startsWith("e2e/"),
  );

const READ =
  /(?:import\.meta\.env|process\.env)\.([A-Z][A-Z0-9_]+)|(?:Deno\.env\.get|\benv)\(\s*["']([A-Z][A-Z0-9_]+)["']/g;

describe(".env.example", () => {
  it("documents every setting the code reads", () => {
    const documented = git(
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "*.env.example",
    )
      .split("\n")
      .filter(Boolean)
      .map((file) => readFileSync(root + file, "utf8"))
      .join("\n");
    const missing = new Set<string>();
    for (const file of sources) {
      for (const match of readFileSync(root + file, "utf8").matchAll(READ)) {
        const name = (match[1] ?? match[2])!;
        if (!UNDOCUMENTED.has(name) && !new RegExp(`^#?\\s*${name}=`, "m").test(documented)) {
          missing.add(`${name} (${file})`);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});
