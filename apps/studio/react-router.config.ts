import type { Config } from "@react-router/dev/config";

// SPA mode: the build is one index.html plus static files, so any backend can serve the studio.
export default { ssr: false } satisfies Config;
