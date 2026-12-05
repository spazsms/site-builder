import type { Config } from "@react-router/dev/config";
import { getSite } from "./app/lib/site-data";

export default {
  // Static output only: loaders run at build time, once per prerendered page.
  ssr: false,
  async prerender() {
    return (await getSite()).pages.map((page) => page.path);
  },
} satisfies Config;
