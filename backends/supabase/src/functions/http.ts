import { ApiError, RateLimitError, ValidationError } from "@site-builder/sdk";
import { createClient } from "@supabase/supabase-js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "Retry-After",
};

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

function problem(error: ApiError) {
  const headers: Record<string, string> = { ...CORS, "Content-Type": "application/problem+json" };
  if (error instanceof RateLimitError && error.retryAfter !== null) {
    headers["Retry-After"] = String(error.retryAfter);
  }
  return new Response(JSON.stringify({ ...error.problem, status: error.status }), {
    status: error.status,
    headers,
  });
}

export const noContent = () => new Response(null, { status: 204, headers: CORS });

/** Serves `handler` for POST with a JSON body; SDK errors become Problem Details answers. */
export function serve(handler: (body: unknown, req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return noContent();
    try {
      if (req.method !== "POST") throw new ApiError(405, { title: "Method not allowed" });
      const body: unknown = await req.json().catch(() => {
        throw new ValidationError([{ pointer: "", detail: "Send a JSON body" }]);
      });
      return await handler(body, req);
    } catch (error) {
      if (error instanceof ApiError) return problem(error);
      console.error(error);
      return problem(new ApiError(500, { title: "Internal error" }));
    }
  });
}

function env(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Acts as the caller: the database functions check their role. */
export const callerClient = (req: Request) =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    ...options,
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });

/** Bypasses row-level security: only for steps the caller's role was checked for. */
export const serviceClient = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), options);

/** Where browsers reach Storage. Inside the local stack SUPABASE_URL is an internal host. */
export const publicUrl = () => Deno.env.get("PUBLIC_SUPABASE_URL") ?? env("SUPABASE_URL");
