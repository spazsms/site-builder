import { spawnSync } from "node:child_process";
import path from "node:path";

/** `npm run e2e:supabase` sets it: the studio runs on the local Supabase stack instead of json-file. */
export const ON_SUPABASE = process.env.E2E_BACKEND === "supabase";

/** Where the setup project keeps the owner's signed-in browser state. */
export const OWNER_STATE = path.resolve(import.meta.dirname, "results/supabase-owner.json");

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

/** Calls a database function with `role`'s own token, as a tampered client would; answers the HTTP status. */
export async function forcedRpc(role: Parameters<typeof seedUser>[0], name: string, args: object) {
  const { url, key } = localSupabase();
  const headers = { apikey: key, "Content-Type": "application/json" };
  const session = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers,
    body: JSON.stringify(seedUser(role)),
  });
  const { access_token } = (await session.json()) as { access_token: string };
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { ...headers, Authorization: `Bearer ${access_token}` },
    body: JSON.stringify(args),
  });
  return res.status;
}

let owner: Promise<string> | undefined;

/** Calls a database function as the seed owner (an access token from a password sign-in). */
export async function rpcAsOwner(name: string, args: object) {
  const { url, key } = localSupabase();
  owner ??= fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(seedUser("owner")),
  })
    .then((res) => res.json() as Promise<{ access_token: string }>)
    .then((body) => body.access_token);
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${await owner}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} failed with ${res.status}: ${await res.text()}`);
  return res.json() as Promise<unknown>;
}
