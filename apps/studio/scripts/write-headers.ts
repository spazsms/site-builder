// Runs after `react-router build`: writes `build/client/_headers` with the studio's Content Security
// Policy (Netlify and Cloudflare Pages format). The studio is a static single page, so the policy
// names the only origins it talks to, from the same VITE_* env the build used.
import {
  commonHeaders,
  headersFile,
  IMMUTABLE,
  inlineScriptHashes,
  originOf,
  policy,
} from "@site-builder/security-headers";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnv } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const client = path.join(root, "build/client");
const env = loadEnv("production", root, "VITE_");

const supabase = originOf(env.VITE_SUPABASE_URL);
// Where `apps/site` serves `/preview` (see app/lib/preview-config.ts for the default).
const preview = originOf(env.VITE_PREVIEW_ORIGIN) ?? "http://localhost:3000";
const hashes = inlineScriptHashes(readFileSync(path.join(client, "index.html"), "utf8"));

const csp = policy({
  "default-src": ["'self'"],
  // 'wasm-unsafe-eval' lets the board's meshopt decoder compile; it does not allow eval().
  "script-src": ["'self'", ...hashes, "'wasm-unsafe-eval'"],
  // Radix dialogs lock page scroll with an injected <style> element (react-remove-scroll), and a
  // static site has no nonce to give it. Scripts stay strict; inline styles cannot run code.
  "style-src": ["'self'", "'unsafe-inline'"],
  // Supabase for data, sign-in and uploads; the preview's origin for the model files it reads.
  // blob: is how three.js reads a model just dropped, and the textures inside one.
  "connect-src": ["'self'", "blob:", ...(supabase ? [supabase] : []), preview],
  // Media thumbnails come from the site (/uploads, /assets) or from Supabase storage.
  "img-src": ["'self'", "data:", "blob:", preview, ...(supabase ? [supabase] : [])],
  // A video in the media library plays from the site (/uploads, /assets) or from Supabase storage.
  // No PDF is embedded (a card links to it), so `frame-src` stays the preview alone.
  "media-src": ["'self'", preview, ...(supabase ? [supabase] : [])],
  "frame-src": [preview],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'none'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
});

writeFileSync(
  path.join(client, "_headers"),
  headersFile([
    { path: "/*", headers: commonHeaders(csp) },
    // The page that names the hashed files is never cached; the Cache-Control rules do not overlap.
    { path: "/", headers: [["Cache-Control", "no-cache"]] },
    { path: "/index.html", headers: [["Cache-Control", "no-cache"]] },
    { path: "/assets/*", headers: [["Cache-Control", IMMUTABLE]] },
  ]),
);
