import { createPipelineServer } from "./app.ts";

const env = (name: string) => process.env[name]?.trim() ?? "";

const token = env("PIPELINE_TOKEN");
const allowedHosts = env("ALLOWED_HOSTS")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);
if (!token) throw new Error("PIPELINE_TOKEN is required.");
if (allowedHosts.length === 0)
  throw new Error("ALLOWED_HOSTS is required (host[:port], comma separated).");

const server = createPipelineServer({
  token,
  allowedHosts,
  ...(env("MAX_BYTES") && { maxBytes: Number(env("MAX_BYTES")) }),
  ...(env("TIMEOUT_MS") && { timeoutMs: Number(env("TIMEOUT_MS")) }),
});
const port = Number(env("PORT") || 8080);
server.listen(port, () => console.warn(`Asset pipeline listening on ${port}`));

// Let a running optimisation finish when the container is stopped.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
