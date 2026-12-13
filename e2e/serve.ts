import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { gzipSync } from "node:zlib";

const types: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".data": "text/x-script",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".glb": "model/gltf-binary",
};

/** Types a host would compress. Models and images are already compact. */
const compressed = new Set([".html", ".css", ".js", ".data", ".svg"]);

/** An export from `npm run e2e:export`, if set; else the built site. */
export const EXPORT_DIR = process.env.E2E_SITE_DIR && path.resolve(process.env.E2E_SITE_DIR);
export const SITE_ROOT =
  EXPORT_DIR || path.resolve(import.meta.dirname, "../apps/site/build/client");
const uploads = path.resolve(import.meta.dirname, "../apps/site/public/uploads");

/** Serves the built site (or `root`, such as an export), as static hosting would. */
export function serve(port: number, root = SITE_ROOT) {
  return createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    // Resolving against "/" first keeps ".." from leaving the site folder.
    let file = path.join(root, path.posix.resolve("/", decodeURIComponent(pathname)));
    if (!path.extname(file)) file = path.join(file, "index.html");
    readFile(file)
      // Studio uploads are not part of the build: they sit in the site's public folder. An export
      // holds its own files, so it gets no fallback that could hide a missing one.
      .catch((error: unknown) =>
        !EXPORT_DIR && root === SITE_ROOT && pathname.startsWith("/uploads/")
          ? readFile(path.join(uploads, path.basename(file)))
          : Promise.reject(error instanceof Error ? error : new Error("not found")),
      )
      .then(
        (body) => {
          const type = types[path.extname(file)] ?? "application/octet-stream";
          const gzip =
            compressed.has(path.extname(file)) &&
            String(request.headers["accept-encoding"]).includes("gzip");
          response.writeHead(200, {
            "content-type": type,
            ...(gzip && { "content-encoding": "gzip" }),
          });
          response.end(gzip ? gzipSync(body) : body);
        },
        () => {
          response.writeHead(404);
          response.end();
        },
      );
  }).listen(port, "127.0.0.1");
}

if (process.argv[1] === import.meta.filename) serve(Number(process.env.PORT ?? 3100));
