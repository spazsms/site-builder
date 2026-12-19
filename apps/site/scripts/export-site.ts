import { liveSite } from "@site-builder/schema";
import { createRestProvider, NotFoundError } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { createJsonFileProvider } from "@site-builder/sdk/node";
import { connectSupabase } from "@site-builder/sdk/supabase";
import { spawnSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import blank from "../../../templates/blank.json";
import { bundleAssets, EXPORT_ASSETS } from "./bundle-assets";
import {
  inlineScriptHashes,
  nginxConf,
  originOf,
  withMetaCsp,
} from "@site-builder/security-headers";
import { buildCsp, headersFile } from "./headers";

export const ADAPTERS = ["json-file", "rest", "supabase"] as const;

export interface ExportOptions {
  adapter: (typeof ADAPTERS)[number];
  site: string;
  /** Output folder: empty, missing, or an earlier export (which is replaced). */
  out: string;
  /** json-file: the data folder. */
  data: string;
  /** rest: the API base url; supabase: the project url. */
  baseUrl?: string;
  /** supabase: the anon (publishable) key. */
  key?: string;
}

const SITE_DIR = path.resolve(import.meta.dirname, "..");
// Root-relative asset URLs are files the site serves itself: its public folder.
const PUBLIC_DIR = path.join(SITE_DIR, "public");
// Marks a folder this command wrote, so a second export may replace it and nothing else.
const MARKER = ".site-export";
// Inside the app: the server build that prerenders the pages imports its packages from node_modules.
const WORK_DIR = path.join(SITE_DIR, "build-export");

// Static imports: `runnerImport` closes its module runner once this module has loaded.
function connect(options: ExportOptions): SiteDataProvider {
  if (options.adapter === "json-file") {
    // The studio's dev server seeds the same template; `user: null` reads as a visitor would.
    return createJsonFileProvider({ dir: options.data, documents: [blank], user: null });
  }
  if (!options.baseUrl) throw new Error(`--adapter=${options.adapter} needs --base-url`);
  if (options.adapter === "rest") return createRestProvider({ baseUrl: options.baseUrl });
  if (!options.key) throw new Error("--adapter=supabase needs the anon key (SUPABASE_ANON_KEY)");
  return connectSupabase(options.baseUrl, options.key).provider;
}

/**
 * The contact form sends to the backend the site was exported from (see `app/lib/submit-form.ts`).
 * A json-file export has none: set `VITE_FORM_*` in the shell to point its forms somewhere.
 */
function formEnv(options: ExportOptions): Record<string, string> {
  if (options.adapter === "json-file" || !options.baseUrl) return {};
  return {
    VITE_FORM_ADAPTER: options.adapter,
    VITE_FORM_URL: options.baseUrl,
    ...(options.key && { VITE_FORM_KEY: options.key }),
  };
}

async function download(source: string): Promise<Uint8Array> {
  if (source.startsWith("/")) {
    const { pathname } = new URL(source, "http://site");
    // Resolving against "/" first keeps ".." inside the public folder.
    return readFile(path.join(PUBLIC_DIR, path.posix.resolve("/", decodeURIComponent(pathname))));
  }
  const response = await fetch(source, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Could not download ${source}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Writes the security headers (`_headers`, `headers.nginx.conf`) and a CSP `<meta>` in every page.
 * The header policy allows the inline scripts of every page by hash; each page's meta only its own.
 */
async function secure(out: string, formOrigin: string | undefined) {
  const pages = (await readdir(out, { recursive: true })).filter((file) => file.endsWith(".html"));
  const html = await Promise.all(pages.map((page) => readFile(path.join(out, page), "utf8")));
  const all = [...new Set(html.flatMap(inlineScriptHashes))];
  await Promise.all(
    pages.map((page, i) => {
      const csp = buildCsp({ hashes: inlineScriptHashes(html[i]!), formOrigin, meta: true });
      return writeFile(path.join(out, page), withMetaCsp(html[i]!, csp));
    }),
  );
  const csp = buildCsp({ hashes: all, formOrigin });
  // The url paths of the pages and of their route data (`/_.data` for the home page).
  const urls = pages.flatMap((page) => {
    const url = `/${page.replace(/(^|\/)index\.html$/, "")}`;
    if (page.startsWith("__")) return [];
    return [url === "/" ? "/" : url, url === "/" ? "/_.data" : `${url}.data`];
  });
  await writeFile(path.join(out, "_headers"), headersFile(csp, urls));
  await writeFile(path.join(out, "headers.nginx.conf"), nginxConf(csp));
}

/**
 * Reads the published document anonymously, copies its assets into the export, builds the site
 * from it with `SITE_EXPORT` and writes the static output to `options.out`.
 */
export async function exportSite(
  options: ExportOptions,
): Promise<{ pages: number; files: number }> {
  const out = path.resolve(options.out);
  const existing = await readdir(out).catch(() => null);
  if (existing && existing.length > 0 && !existing.includes(MARKER)) {
    throw new Error(`${out} is not empty and is not an earlier export. Choose an empty folder.`);
  }

  const provider = connect(options);
  const published = await provider.getPublishedSite(options.site).catch((error: unknown) => {
    if (error instanceof NotFoundError) {
      throw new Error(`Nothing is published for site ${options.site}.`, { cause: error });
    }
    throw error;
  });
  // Before the assets are listed, so the file of a draft is not copied either.
  const { doc, files } = bundleAssets(liveSite(published));
  // Every download before the build, so a missing file fails in seconds.
  const bytes = await Promise.all(files.map((file) => download(file.source)));

  const work = WORK_DIR;
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  try {
    const document = path.join(work, "site.json");
    await writeFile(document, JSON.stringify(doc));
    const build = spawnSync("npx", ["react-router", "build"], {
      cwd: SITE_DIR,
      stdio: "inherit",
      env: {
        ...process.env,
        // `runnerImport` sets NODE_ENV=development, which would ship React's development build.
        NODE_ENV: "production",
        SITE_DOCUMENT: document,
        SITE_EXPORT: "1",
        SITE_BUILD_DIR: path.join(work, "build"),
        ...formEnv(options),
      },
    });
    if (build.status !== 0) throw new Error("The site build failed (see above).");

    await rm(out, { recursive: true, force: true });
    await cp(path.join(work, "build", "client"), out, { recursive: true });
    const assets = path.join(out, EXPORT_ASSETS);
    await mkdir(assets, { recursive: true });
    await Promise.all(files.map((file, i) => writeFile(path.join(assets, file.name), bytes[i]!)));
    await secure(out, originOf(formEnv(options).VITE_FORM_URL ?? process.env.VITE_FORM_URL));
    await writeFile(path.join(out, MARKER), `${options.adapter} ${options.site}\n`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  return { pages: doc.pages.length, files: files.length };
}
