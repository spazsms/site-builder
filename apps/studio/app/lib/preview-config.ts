/**
 * The one origin the studio talks to over the bridge: where `apps/site` serves `/preview`. Set
 * VITE_PREVIEW_ORIGIN when the site is not on the dev port.
 */
export const PREVIEW_ORIGIN: string =
  (import.meta.env.VITE_PREVIEW_ORIGIN as string | undefined) ?? "http://localhost:3000";
