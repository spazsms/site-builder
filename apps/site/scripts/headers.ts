// The security headers of an exported site: a strict Content Security Policy that allows each inline
// script by its hash (never `unsafe-inline`), written as `_headers` (Netlify, Cloudflare Pages) and
// `headers.nginx.conf`, and as a `<meta>` CSP in each page for hosts with no header control.
import { createHash } from "node:crypto";

/** `'sha256-...'` source for each inline `<script>` in a page, in order, without duplicates. */
export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  // Scripts with a `src` are files (covered by 'self'); an inline one is allowed by its exact text.
  for (const [, attributes = "", text = ""] of html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/g,
  )) {
    if (/\bsrc\s*=/.test(attributes) || text.trim() === "") continue;
    hashes.add(`'sha256-${createHash("sha256").update(text).digest("base64")}'`);
  }
  return [...hashes];
}

export interface CspOptions {
  /** Hashes from `inlineScriptHashes`, for every page the policy covers. */
  hashes: string[];
  /** The form backend's origin (from `VITE_FORM_URL`), the only other place the page may call. */
  formOrigin?: string | undefined;
  /** A `<meta>` policy cannot carry `frame-ancestors` (browsers ignore it and log an error). */
  meta?: boolean;
}

export function buildCsp({ hashes, formOrigin, meta = false }: CspOptions): string {
  const directives = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the meshopt decoder compile its WebAssembly; it does not allow eval().
    `script-src 'self' ${[...hashes, "'wasm-unsafe-eval'"].join(" ")}`,
    // Inline style attributes (the server-rendered pages carry some), but no inline <style> elements.
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    `connect-src 'self'${formOrigin ? ` ${formOrigin}` : ""}`,
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    ...(meta ? [] : ["frame-ancestors 'none'"]),
  ];
  return directives.join("; ");
}

/** The origin of a url, or undefined when it is empty or not a url. */
export function originOf(url: string | undefined): string | undefined {
  try {
    return url ? new URL(url).origin : undefined;
  } catch {
    return undefined;
  }
}

/** The headers every response gets, besides the cache rules. */
function commonHeaders(csp: string): [string, string][] {
  return [
    ["Content-Security-Policy", csp],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ];
}

/** Vite file names carry a hash and asset files are named after their unique ids. */
const IMMUTABLE = "public, max-age=31536000, immutable";

/**
 * `_headers`: Netlify and Cloudflare Pages read this format. HTML and route data (`documents`, as
 * url paths) are never cached; the Cache-Control rules do not overlap, because hosts merge the
 * values of every matching rule.
 */
export function headersFile(csp: string, documents: string[]): string {
  const block = (pathPattern: string, headers: [string, string][]) =>
    `${pathPattern}\n${headers.map(([name, value]) => `  ${name}: ${value}`).join("\n")}\n`;
  return [
    block("/*", commonHeaders(csp)),
    ...documents.map((url) => block(url, [["Cache-Control", "no-cache"]])),
    block("/assets/*", [["Cache-Control", IMMUTABLE]]),
  ].join("\n");
}

/** `headers.nginx.conf`: include inside a `server` block. */
export function nginxConf(csp: string): string {
  const add = (name: string, value: string) => `add_header ${name} "${value}" always;`;
  return [
    "# Security headers for the exported site. Include inside `server { ... }`.",
    "# nginx drops a parent's add_header lines in a block that has its own, so repeat these there.",
    ...commonHeaders(csp).map(([name, value]) => add(name, value)),
    add("Cache-Control", "no-cache"),
    "location /assets/ {",
    `  ${add("Cache-Control", IMMUTABLE)}`,
    ...commonHeaders(csp).map(([name, value]) => `  ${add(name, value)}`),
    "}",
    "",
  ].join("\n");
}

/** Puts a CSP `<meta>` first in `<head>`, before any script it must govern. */
export function withMetaCsp(html: string, csp: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp.replaceAll('"', "&quot;")}"/>`;
  if (!/<head[^>]*>/.test(html)) throw new Error("The page has no <head> to put a CSP meta in.");
  return html.replace(/<head[^>]*>/, (head) => `${head}${meta}`);
}
