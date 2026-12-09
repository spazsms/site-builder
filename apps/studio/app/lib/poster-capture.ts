import { createContext } from "react";

/**
 * Takes a picture of the selected scene section in the preview: a WebP of what it draws now, or
 * null when the preview cannot give one. The editor provides it; a model card uses it for
 * "Use this view as poster".
 */
export const PosterCapture = createContext<(() => Promise<Blob | null>) | null>(null);
