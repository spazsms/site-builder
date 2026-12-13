import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RoleSchema } from "@site-builder/contract";
import type { Member, Role } from "@site-builder/contract";
import { optimiseFile } from "@site-builder/asset-pipeline";
import { createMemoryProvider, createRestProvider } from "@site-builder/sdk";
import { createJsonFileProvider, createSiteDataMiddleware } from "@site-builder/sdk/node";
import { createSupabaseProvider, rpc } from "@site-builder/sdk/supabase";
import { createClient } from "@supabase/supabase-js";
import type { LocalProvider } from "@site-builder/sdk/node";
import blank from "../../../../templates/blank.json" with { type: "json" };
import type { ConformanceTarget } from "./suite";

/** The seed every local target uses: one member per role, ids `conformance-<role>`. */
export const SEED_MEMBERS: Member[] = RoleSchema.options.map((role) => ({
  user: { id: `conformance-${role}`, name: `Conformance ${role}` },
  role,
}));
const userId = (role: Role) => `conformance-${role}`;

function local(name: string, provider: LocalProvider): ConformanceTarget {
  return {
    pipeline: true,
    name,
    siteId: blank.site.id,
    as: (role) => provider.as(role ? { id: userId(role), name: `Conformance ${role}` } : null),
    userId,
    reset: () => provider.reset(),
    seedSubmissions: (formId, count) => seed(provider, blank.site.id, formId, count),
  };
}

/** The providers have no rate limit (only the middleware does), so submitting is the seed. */
async function seed(provider: LocalProvider, siteId: string, formId: string, count: number) {
  const anonymous = provider.as(null);
  for (let n = 1; n <= count; n++) await anonymous.submitForm(siteId, formId, { n });
}

export const memoryTarget = () =>
  local("memory", createMemoryProvider([blank], { members: SEED_MEMBERS, optimise: optimiseFile }));

export async function jsonFileTarget() {
  const dir = await mkdtemp(join(tmpdir(), "conformance-"));
  const uploads = { dir: join(dir, "uploads"), url: "/uploads" };
  return local(
    "json-file",
    createJsonFileProvider({
      dir,
      documents: [blank],
      uploads,
      members: SEED_MEMBERS,
      optimise: optimiseFile,
    }),
  );
}

/** Test sign-in for the dev middleware: `Authorization: Bearer <user id>`. Never in a real server. */
const bearerUser = (req: IncomingMessage) => {
  const id = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
  return SEED_MEMBERS.find((m) => m.user.id === id)?.user ?? null;
};

/**
 * Any REST backend at `baseUrl`, signed in with a bearer token per role (`tokens`), reset with
 * `POST /__test/reset`. The seed's member ids come from `userIds`.
 */
export function restTarget(options: {
  name?: string;
  baseUrl: string;
  siteId: string;
  tokens: Record<Role, string>;
  userIds: Record<Role, string>;
  formLimit?: number;
  pipeline?: boolean;
  seedSubmissions?: ConformanceTarget["seedSubmissions"];
}): ConformanceTarget {
  return {
    pipeline: options.pipeline,
    name: options.name ?? `rest ${options.baseUrl}`,
    siteId: options.siteId,
    as: (role) =>
      createRestProvider({
        baseUrl: options.baseUrl,
        auth: role ? { mode: "bearer", token: () => options.tokens[role] } : { mode: "none" },
      }),
    userId: (role) => options.userIds[role],
    async reset() {
      const res = await fetch(`${options.baseUrl}/__test/reset`, { method: "POST" });
      if (!res.ok) throw new Error(`Reset failed with ${res.status}; is the test hook on?`);
    },
    formLimit: options.formLimit,
    seedSubmissions: options.seedSubmissions,
  };
}

/** The rest adapter against the dev middleware over a json-file provider, on a free port. */
export async function devServerTarget() {
  const dir = await mkdtemp(join(tmpdir(), "conformance-rest-"));
  const provider = createJsonFileProvider({
    dir,
    documents: [blank],
    uploads: { dir: join(dir, "uploads"), url: "/uploads" },
    members: SEED_MEMBERS,
    optimise: optimiseFile,
  });
  const formLimit = 3;
  const middleware = createSiteDataMiddleware(provider, {
    authenticate: bearerUser,
    testReset: true,
    formLimit: { max: formLimit, windowMs: 60_000 },
  });
  const server = createServer(
    (req, res) => void middleware(req, res, () => res.writeHead(404).end()),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  server.unref();
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  const byRole = Object.fromEntries(RoleSchema.options.map((r) => [r, userId(r)])) as Record<
    Role,
    string
  >;
  return restTarget({
    name: "rest (dev middleware)",
    baseUrl,
    siteId: blank.site.id,
    tokens: byRole,
    userIds: byRole,
    formLimit,
    pipeline: true,
    // The middleware limits forms per client; the provider under it does not.
    seedSubmissions: (formId, count) => seed(provider, blank.site.id, formId, count),
  });
}

/**
 * The Supabase backend (backends/supabase) at `url`, with the local seed: one user per role,
 * `<role>@site-builder.test` with password `local-only-password`, reset by `public.test_reset()`.
 */
export async function supabaseTarget(options: {
  url: string;
  anonKey: string;
  siteId?: string;
  formLimit?: number;
  /** The stack runs the asset pipeline (`npm run start -w backends/supabase` does). */
  pipeline?: boolean;
}): Promise<ConformanceTarget> {
  const client = () =>
    createClient(options.url, options.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const anonymous = client();
  const signedIn = await Promise.all(
    RoleSchema.options.map(async (role) => {
      const user = client();
      const { data, error } = await user.auth.signInWithPassword({
        email: `${role}@site-builder.test`,
        password: "local-only-password",
      });
      if (error)
        throw new Error(`Sign-in as ${role} failed: ${error.message}; is the seed loaded?`);
      return [role, { provider: createSupabaseProvider(user), id: data.user.id }] as const;
    }),
  );
  const byRole = Object.fromEntries(signedIn) as Record<
    Role,
    { provider: ReturnType<typeof createSupabaseProvider>; id: string }
  >;
  const anonymousProvider = createSupabaseProvider(anonymous);
  return {
    name: `supabase ${options.url}`,
    siteId: options.siteId ?? blank.site.id,
    as: (role) => (role ? byRole[role].provider : anonymousProvider),
    userId: (role) => byRole[role].id,
    reset: () => rpc(anonymous, "test_reset"),
    formLimit: options.formLimit,
    pipeline: options.pipeline,
    // The local seed's helper (backends/supabase/supabase/seed.sql), past the rate limit.
    seedSubmissions: (formId, count) =>
      rpc(anonymous, "test_seed_submissions", {
        site_id: options.siteId ?? blank.site.id,
        form_id: formId,
        amount: count,
      }),
  };
}
