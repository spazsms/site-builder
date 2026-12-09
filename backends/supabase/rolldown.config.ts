import { defineConfig } from "rolldown";

// Each edge function is bundled into one file: the Deno edge runtime cannot resolve the workspace
// packages (or their extensionless imports). Output is git-ignored; `npm run start` builds it.
export default ["complete-upload", "submit-form"].map((name) =>
  defineConfig({
    input: `src/functions/${name}.ts`,
    platform: "browser",
    output: { file: `supabase/functions/${name}/index.js`, format: "esm", minify: true },
  }),
);
