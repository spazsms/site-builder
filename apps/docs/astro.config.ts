import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    starlight({
      title: "Site Builder",
      description: "Build scroll-driven 3D and motion marketing sites from sections.",
      sidebar: [
        { label: "Start", items: [{ slug: "index" }] },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
      ],
    }),
  ],
});
