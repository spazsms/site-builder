import { createRestProvider } from "@site-builder/sdk";
import { createQueryClient } from "@site-builder/sdk/react";

/** The only door to data: route loaders and hooks both use this provider and this query client. */
export const provider = createRestProvider({ baseUrl: "/api" });
export const queryClient = createQueryClient();

// shortcut: one site per install, so the id is fixed (templates/blank.json). Phase 3 takes it
// from the signed-in user's site.
export const SITE_ID = "site_blank";
