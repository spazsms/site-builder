import type { Config } from "@react-router/dev/config";
import { getSite } from "./app/lib/site-data";

export default {
  // Static output only: loaders run at build time, once per prerendered page.
  ssr: false,
  async prerender() {
    // "/preview" is a client-only shell: the studio fills it over the bridge.
    return [...(await getSite()).pages.map((page) => page.path), "/preview"];
  },
} satisfies Config;
