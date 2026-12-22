import { createRestProvider, scriptedFill } from "@site-builder/sdk";
import type { SessionAuth, SiteDataProvider } from "@site-builder/sdk";
import { createQueryClient } from "@site-builder/sdk/react";

const env = import.meta.env as Record<string, string | undefined>;

/**
 * VITE_DATA_ADAPTER picks the backend: `json-file` (default; the dev server's /api over files in
 * .data/) or `supabase` (VITE_SUPABASE_URL and VITE_SUPABASE_KEY, see .env.example).
 */
async function connect(): Promise<{ provider: SiteDataProvider; auth: SessionAuth | null }> {
  const adapter = env.VITE_DATA_ADAPTER ?? "json-file";
  if (adapter === "supabase") {
    const url = env.VITE_SUPABASE_URL;
    const key = env.VITE_SUPABASE_KEY;
    if (!url || !key) {
      throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_KEY (see apps/studio/.env.example)");
    }
    // Loaded only here, so a studio on another backend does not ship supabase-js.
    const { connectSupabase } = await import("@site-builder/sdk/supabase");
    return connectSupabase(url, key);
  }
  if (adapter !== "json-file") {
    throw new Error(`VITE_DATA_ADAPTER is ${adapter}: use json-file or supabase`);
  }
  // Claude is not connected: the dev backend answers "Ask Claude" from a script, and has no route for
  // it, so the script runs here. Supabase has no `fillShape`, so its studio shows no prompt box.
  const provider: SiteDataProvider = {
    ...createRestProvider({ baseUrl: "/api" }),
    fillShape: (_siteId, request, signal) => scriptedFill(request, signal),
  };
  return { provider, auth: null };
}

/**
 * The only door to data: route loaders and hooks both use this provider and this query client.
 * `auth` is null when the backend has no sessions (json-file: every call is the local owner).
 */
export const { provider, auth } = await connect();
export const queryClient = createQueryClient();

// shortcut: one site per install, so the id is fixed (templates/blank.json and the Supabase seed).
export const SITE_ID = "site_blank";
