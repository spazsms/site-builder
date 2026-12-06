/**
 * The one origin allowed to drive the preview over the bridge. Set VITE_STUDIO_ORIGIN when the
 * studio is not on the dev port.
 */
export const STUDIO_ORIGIN: string =
  (import.meta.env.VITE_STUDIO_ORIGIN as string | undefined) ?? "http://localhost:3001";
