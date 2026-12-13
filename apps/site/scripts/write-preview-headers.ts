// Runs after `react-router build`: writes `build/client/_headers` so that only the studio can put
// `/preview` in a frame. The preview takes its document over the bridge and shows a live site, so a
// page on any other origin must not be able to embed it. (An export has no `/preview`, and gets its
// own headers from `npm run export`.)
import { commonHeaders, headersFile, originOf, policy } from "@site-builder/security-headers";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnv } from "vite";

const root = path.resolve(import.meta.dirname, "..");
// The same default as app/lib/preview-config.ts.
const studio =
  originOf(loadEnv("production", root, "VITE_").VITE_STUDIO_ORIGIN) ?? "http://localhost:3001";

writeFileSync(
  path.join(root, "build/client/_headers"),
  headersFile([
    { path: "/preview", headers: commonHeaders(policy({ "frame-ancestors": [studio] })) },
  ]),
);
