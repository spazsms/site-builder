// The provider `npm run template` writes through, per adapter. Loaded with `runnerImport`.
import { createRestProvider } from "@site-builder/sdk";
import type { SiteDataProvider } from "@site-builder/sdk";
import { createJsonFileProvider } from "@site-builder/sdk/node";
import { connectSupabase } from "@site-builder/sdk/supabase";
import { optimiseFile } from "@site-builder/asset-pipeline";
import { PUBLIC_DIR } from "./load-template.ts";
import path from "node:path";
import blank from "../templates/blank.json" with { type: "json" };

export { loadTemplate } from "./load-template.ts";

export async function connect(options: {
  adapter: string;
  data: string;
  baseUrl?: string;
  key?: string;
}): Promise<SiteDataProvider> {
  if (options.adapter === "json-file") {
    // The studio's dev server settings: uploads land in the site's public folder, served at /uploads.
    return createJsonFileProvider({
      dir: options.data,
      documents: [blank],
      uploads: { dir: path.join(PUBLIC_DIR, "uploads"), url: "/uploads" },
      optimise: optimiseFile,
    });
  }
  if (!options.baseUrl) throw new Error(`--adapter=${options.adapter} needs --base-url`);
  if (options.adapter === "rest") {
    const token = process.env.SITE_TOKEN;
    return createRestProvider({
      baseUrl: options.baseUrl,
      auth: token ? { mode: "bearer", token: () => token } : { mode: "none" },
    });
  }
  if (!options.key) throw new Error("--adapter=supabase needs the anon key (SUPABASE_ANON_KEY)");
  const { provider, auth } = connectSupabase(options.baseUrl, options.key);
  await auth.signIn(
    process.env.SITE_EMAIL ?? "owner@site-builder.test",
    process.env.SITE_PASSWORD ?? "local-only-password",
  );
  return provider;
}
