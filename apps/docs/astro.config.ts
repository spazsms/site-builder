import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";

export default defineConfig({
  integrations: [
    starlight({
      title: "Site Builder",
      description: "Build scroll-driven 3D and motion marketing sites from sections.",
      // A broken link or anchor fails the build, so the `docs` CI job is the link checker.
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: "Start", items: [{ slug: "index" }, { slug: "guides/getting-started" }] },
        {
          label: "Guides",
          items: [
            { slug: "guides/using-the-studio" },
            { slug: "guides/export-and-deploy" },
            { slug: "guides/backends" },
            { slug: "guides/writing-a-block" },
            { slug: "guides/writing-an-adapter" },
            { slug: "guides/budgets-accessibility-security" },
          ],
        },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
      ],
    }),
  ],
});
