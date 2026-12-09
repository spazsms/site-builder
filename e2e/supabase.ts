import { spawnSync } from "node:child_process";
import path from "node:path";

/** The local Supabase stack's URL and anon key (`npm run start -w backends/supabase` first). */
export function localSupabase() {
  const status = spawnSync("supabase", ["status", "-o", "json"], {
    cwd: path.resolve(import.meta.dirname, "../backends/supabase"),
    encoding: "utf8",
  });
  if (status.status !== 0) {
    throw new Error("Local Supabase is not running: npm run start -w backends/supabase");
  }
  const local = JSON.parse(status.stdout) as { API_URL: string; ANON_KEY: string };
  return { url: local.API_URL, key: local.ANON_KEY };
}

/** Back to the seed: `public.test_reset()`, which exists only in the local seed. */
export async function resetSupabase() {
  const { url, key } = localSupabase();
  const res = await fetch(`${url}/rest/v1/rpc/test_reset`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`Reset failed with ${res.status}`);
}

/** The seed's users: `<role>@site-builder.test`, password `local-only-password`. */
export const seedUser = (role: "owner" | "admin" | "editor" | "viewer") => ({
  email: `${role}@site-builder.test`,
  password: "local-only-password",
});
