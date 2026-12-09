import type { Config } from "@react-router/dev/config";
import { getSite } from "./app/lib/site-data";

export default {
  // Static output only: loaders run at build time, once per prerendered page.
  ssr: false,
  // `npm run export` builds elsewhere, so the regular build (and the e2e specs on it) stay.
  buildDirectory: process.env.SITE_BUILD_DIR ?? "build",
  async prerender() {
    const pages = (await getSite()).pages.map((page) => page.path);
    // "/preview" is a client-only shell the studio fills over the bridge; an export has no studio.
    return process.env.SITE_EXPORT ? pages : [...pages, "/preview"];
  },
} satisfies Config;
