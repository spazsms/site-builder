// The security headers of an exported site (`npm run export`): the policy, and the `_headers` rules.
import {
  commonHeaders,
  headersFile as formatHeaders,
  IMMUTABLE,
  policy,
} from "@site-builder/security-headers";

export interface CspOptions {
  /** Hashes from `inlineScriptHashes`, for every page the policy covers. */
  hashes: string[];
  /** The form backend's origin (from `VITE_FORM_URL`), the only other place the page may call. */
  formOrigin?: string | undefined;
  /** A `<meta>` policy cannot carry `frame-ancestors` (browsers ignore it and log an error). */
  meta?: boolean;
}

export function buildCsp({ hashes, formOrigin, meta = false }: CspOptions): string {
  return policy({
    "default-src": ["'self'"],
    // 'wasm-unsafe-eval' lets the meshopt decoder compile its WebAssembly; it does not allow eval().
    "script-src": ["'self'", ...hashes, "'wasm-unsafe-eval'"],
    // Inline style attributes (the server-rendered pages carry some), but no inline <style> elements.
    "style-src": ["'self'"],
    "style-src-attr": ["'unsafe-inline'"],
    "connect-src": ["'self'", ...(formOrigin ? [formOrigin] : [])],
    "img-src": ["'self'", "data:", "blob:"],
    // A video item plays a file of the site's own; nothing else may load as media.
    "media-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    ...(meta ? {} : { "frame-ancestors": ["'none'"] }),
  });
}

/**
 * `_headers` for the export. HTML and route data (`documents`, as url paths) are never cached;
 * hashed files are. The Cache-Control rules do not overlap.
 */
export function headersFile(csp: string, documents: string[]): string {
  return formatHeaders([
    { path: "/*", headers: commonHeaders(csp) },
    ...documents.map((path) => ({
      path,
      headers: [["Cache-Control", "no-cache"]] as [string, string][],
    })),
    { path: "/assets/*", headers: [["Cache-Control", IMMUTABLE]] },
  ]);
}
