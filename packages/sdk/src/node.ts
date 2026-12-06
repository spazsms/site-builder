// Node-only entry (`@site-builder/sdk/node`): keeps node:fs and node:http out of browser bundles.
import { createSiteDataMiddleware } from "./middleware";

export { createJsonFileProvider } from "./json-file";
export { createSiteDataMiddleware } from "./middleware";

/** Vite plugin: serves the draft routes from the dev server. Typed structurally so sdk needs no vite dependency. */
export function siteDataPlugin(...args: Parameters<typeof createSiteDataMiddleware>) {
  const middleware = createSiteDataMiddleware(...args);
  return {
    name: "site-builder:site-data",
    configureServer(server: { middlewares: { use(handler: typeof middleware): void } }) {
      server.middlewares.use(middleware);
    },
  };
}
