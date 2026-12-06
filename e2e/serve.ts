import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const types: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".data": "text/x-script",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".glb": "model/gltf-binary",
};

const root = path.resolve(import.meta.dirname, "../apps/site/build/client");

/** Serves the built site, as static hosting would. */
export function serve(port: number) {
  return createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    // Resolving against "/" first keeps ".." from leaving the site folder.
    let file = path.join(root, path.posix.resolve("/", decodeURIComponent(pathname)));
    if (!path.extname(file)) file = path.join(file, "index.html");
    readFile(file).then(
      (body) => {
        const type = types[path.extname(file)] ?? "application/octet-stream";
        response.writeHead(200, { "content-type": type });
        response.end(body);
      },
      () => {
        response.writeHead(404);
        response.end();
      },
    );
  }).listen(port, "127.0.0.1");
}

if (process.argv[1] === import.meta.filename) serve(Number(process.env.PORT ?? 3100));
