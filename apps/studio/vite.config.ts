import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { zodJitless } from "@site-builder/schema/vite";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import blank from "../../templates/blank.json" with { type: "json" };

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    zodJitless(),
    {
      // Dev only: serves /api/sites/:id/draft from files in .data/, starting from templates/blank.json.
      // A build is static; in production /api comes from a backend (Phase 3).
      name: "site-builder:dev-data",
      async configureServer(server) {
        // Loaded through Vite, not imported: the config loader runs workspace packages natively,
        // and Node cannot resolve their extensionless TypeScript imports.
        const { createJsonFileProvider, createSiteDataMiddleware } = (await server.ssrLoadModule(
          "@site-builder/sdk/node",
        )) as typeof import("@site-builder/sdk/node");
        const { optimiseFile } = (await server.ssrLoadModule(
          "@site-builder/asset-pipeline",
        )) as typeof import("@site-builder/asset-pipeline");
        // The site's public folder, so the preview (and a build of the site) serves uploads at
        // /uploads/<file>.
        const uploads = fileURLToPath(new URL("../site/public/uploads", import.meta.url));
        // The canvas editor draws the page itself, so the studio serves the same files. The
        // browser reads the type from the bytes (and three.js needs none).
        server.middlewares.use("/uploads", (req, res, next) => {
          const file = path.join(uploads, path.basename((req.url ?? "").split("?")[0]!));
          if (!/\.(glb|png|jpe?g|webp|gif|mp4|webm|pdf)$/.test(file) || !existsSync(file)) {
            return next();
          }
          createReadStream(file).pipe(res);
        });
        const provider = createJsonFileProvider({
          // STUDIO_DATA_DIR lets the e2e run keep its drafts apart from yours.
          dir: process.env.STUDIO_DATA_DIR ?? fileURLToPath(new URL("./.data", import.meta.url)),
          documents: [blank],
          uploads: { dir: uploads, url: "/uploads" },
          // Models and images are compressed in this process, as the pipeline service would.
          optimise: optimiseFile,
        });
        // The middleware answers its own errors, so the returned promise never rejects.
        const middleware = createSiteDataMiddleware(provider);
        server.middlewares.use((req, res, next) => void middleware(req, res, next));
      },
    },
  ],
  server: { port: 3001, strictPort: true },
  // Vite scans .html files for dependencies and the studio has none: without these entries a cold
  // dev server rebundles during the first page load, which then sticks on a 504.
  optimizeDeps: { entries: ["app/root.tsx", "app/routes/*.tsx"] },
});
