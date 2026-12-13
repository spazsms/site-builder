// Vite plugin for a browser build under a strict Content Security Policy. Zod probes `new Function`
// when it builds its first object schema, to compile faster parsers; the browser reports that probe
// as a violation even though Zod catches the error. Zod reads its settings from
// `globalThis.__zod_globalConfig`, so the plugin sets `jitless` inside Zod's own core module: that
// runs before any schema is built, whatever order the bundler gives the app's chunks. No imports,
// so a `vite.config.ts` that Node loads natively can use it.
export function zodJitless() {
  return {
    name: "site-builder:zod-jitless",
    apply: "build" as const,
    // The server build (prerendering) runs in Node, where the faster parsers are fine.
    applyToEnvironment: (environment: { config: { consumer: string } }) =>
      environment.config.consumer === "client",
    transform(code: string, id: string) {
      if (!/[\\/]zod[\\/]v4[\\/]core[\\/]core\.js$/.test(id)) return null;
      return `${code}\nglobalThis.__zod_globalConfig.jitless = true;\n`;
    },
  };
}
