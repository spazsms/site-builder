// Builds the security headers of a static site: a Content Security Policy that allows each inline
// script by its hash (never `unsafe-inline`), written as `_headers` (Netlify, Cloudflare Pages) and
// an nginx include, or as a `<meta>` CSP for hosts with no header control. The site's export and the
// studio's build each set their own policy; this module only formats. One file with no workspace
// imports, so a build script can run it with plain Node.
import { createHash } from "node:crypto";

/** `'sha256-...'` source for each inline `<script>` in a page, in order, without duplicates. */
export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  // A scan with indexOf, not one big regex: a regex that spans open tag to close tag backtracks
  // quadratically on a page with many `<script` or `</script` and no `>` (CodeQL js/polynomial-redos).
  const open = /<script(?=[\s/>])/gi;
  const close = /<\/script/gi;
  while (open.exec(html)) {
    const tagEnd = html.indexOf(">", open.lastIndex);
    if (tagEnd < 0) break;
    close.lastIndex = tagEnd;
    const end = close.exec(html);
    if (!end) break;
    const attributes = html.slice(open.lastIndex, tagEnd);
    const text = html.slice(tagEnd + 1, end.index);
    // Resume after the close tag's own `>`; a close tag with no `>` ends the scan.
    const closeEnd = html.indexOf(">", close.lastIndex);
    if (closeEnd < 0) break;
    open.lastIndex = closeEnd + 1;
    // Scripts with a `src` are files (covered by 'self'); an inline one is allowed by its exact text.
    if (/\bsrc\s*=/.test(attributes) || text.trim() === "") continue;
    hashes.add(`'sha256-${createHash("sha256").update(text).digest("base64")}'`);
  }
  return [...hashes];
}

/** A policy from its directives: `{ "default-src": ["'self'"] }` becomes `default-src 'self'`. */
export function policy(directives: Record<string, string[]>): string {
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(" "))
    .join("; ");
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
export function commonHeaders(csp: string): [string, string][] {
  return [
    ["Content-Security-Policy", csp],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ];
}

/** For files whose names carry a hash, or an id that is never reused. */
export const IMMUTABLE = "public, max-age=31536000, immutable";

/** One `_headers` rule: a path pattern and its headers. */
export interface HeaderRule {
  path: string;
  headers: [string, string][];
}

/**
 * `_headers` text. Hosts merge the values of every rule that matches a path, so the rules must not
 * set the same header twice for one path.
 */
export function headersFile(rules: HeaderRule[]): string {
  return rules
    .map(
      ({ path, headers }) =>
        `${path}\n${headers.map(([name, value]) => `  ${name}: ${value}`).join("\n")}\n`,
    )
    .join("\n");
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
  // `[^<>]*` keeps a run of `<head` with no `>` linear; `\b` skips `<header>`.
  const head = /<head\b[^<>]*>/i.exec(html);
  if (!head) throw new Error("The page has no <head> to put a CSP meta in.");
  const end = head.index + head[0].length;
  return html.slice(0, end) + meta + html.slice(end);
}
