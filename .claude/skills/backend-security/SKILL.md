---
name: backend-security
description: Server-side security for Node/TypeScript APIs mapped to the OWASP Top 10 - hardened app setup (helmet, CORS, body limits, trust proxy), broken access control/IDOR, injection, mass assignment, SSRF, path traversal, command injection, webhook signature checks, secure cookies, dependency and security logging. Use when creating a backend, adding endpoints, handling user-supplied URLs/paths, receiving webhooks, or doing a security review before release.
---

# Backend Security

The server is the only place rules are actually enforced. Assume every request is hostile until validated, authenticated and authorized.

## Core rules (OWASP Top 10 oriented)

1. **Broken access control (A01): authorize every request, at the object level.** Being logged in is not permission. Check that *this* user may act on *this* record, inside the service, and scope DB queries by owner/tenant. Deny by default.
2. **Injection (A03): parameterize everything.** SQL, NoSQL operators, shell commands, LDAP, templates. Never concatenate input (see `query-handling`).
3. **Validate all input with a schema and allowlist fields** to block mass assignment (`role: "admin"` in a profile update). See `input-validation`.
4. **Cryptographic failures (A02):** TLS everywhere, strong password hashing, encryption for sensitive data at rest (see `hashing`).
5. **Security misconfiguration (A05):** security headers, no stack traces or verbose errors in production, no default credentials, disable `x-powered-by`, least-privilege DB user.
6. **Vulnerable components (A06):** lockfile, `npm audit`, Dependabot, remove unused deps.
7. **Auth failures (A07):** proven auth library, rate-limited login, secure sessions (see `auth`, `rate-limiting`).
8. **Integrity (A08):** verify webhook signatures; don't deserialize untrusted data into code; pin CI actions.
9. **Logging & monitoring (A09):** log security events (login failures, permission denials, rate-limit hits) without secrets (see `error-handling-logging`).
10. **SSRF (A10):** never fetch arbitrary user-supplied URLs from the server without an allowlist and private-IP blocking.
11. **Limit everything:** body size, upload size, page size, query complexity, request timeouts.
12. **Secrets from env/secret store only** (see `config-and-secrets`).

## Hardened Express app

```ts
// server/src/app.ts
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./config/env";

export function buildApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // ONLY if exactly one proxy/load balancer sits in front; otherwise req.ip is spoofable

  app.use(helmet()); // sensible security headers (CSP, HSTS, nosniff, frame-ancestors...)
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use(requestId());
  app.use(httpLogger);
  app.use("/api", globalRateLimiter);

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler); // generic messages in production
  return app;
}
```

## Access control: prevent IDOR / BOLA

```ts
// Bad: any logged-in user can read any application by guessing IDs
const app = await repo.findById(req.params.id);

// Good: ownership enforced in the query; 404 avoids revealing existence
async function getApplication(user: AuthUser, id: string) {
  const application = can(user, "application:read:any")
    ? await repo.findById(id)                        // explicit admin path
    : await repo.findOne({ id, ownerId: user.id });  // owner-scoped query
  if (!application) throw new NotFoundError("Application"); // 404 hides whether it exists
  return application;
}
```
Simpler rule of thumb: **every query for user-owned data includes the owner/tenant in the `WHERE` clause**, and admin access is a separate, explicit code path. Write a test that user A cannot read/update/delete user B's record.

## Mass assignment

```ts
// Bad
await prisma.user.update({ where: { id }, data: req.body }); // body may contain role, isVerified...

// Good: schema strips unknown keys; only allowed fields reach the DB
const UpdateProfileBody = z.object({ name: z.string().min(1).max(100), phone: z.string().max(20).optional() });
const data = UpdateProfileBody.parse(req.body);
await prisma.user.update({ where: { id: req.user.id }, data });
```

## SSRF: fetching user-provided URLs

```ts
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";

const ALLOWED_HOSTS = new Set(["images.example-cdn.com"]);

export async function assertSafeOutboundUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new BadRequestError("Only https URLs are allowed");
  if (!ALLOWED_HOSTS.has(url.hostname)) throw new BadRequestError("Host not allowed");
  const addresses = await lookup(url.hostname, { all: true });
  for (const { address } of addresses) {
    if (ipaddr.parse(address).range() !== "unicast") throw new BadRequestError("Address not allowed"); // blocks private, loopback, link-local
  }
  return url;
}
// Also: disable redirects (redirect: "manual") or re-check each hop, set a short timeout and a max response size.
```

## Path traversal

```ts
import path from "node:path";
const BASE = path.resolve("/srv/app/storage");

export function resolveInside(base: string, userPath: string): string {
  const full = path.resolve(base, userPath);
  if (full !== base && !full.startsWith(base + path.sep)) throw new ForbiddenError("Invalid path");
  return full;
}
```
Better: never use user input in paths at all; look files up by DB ID and use generated storage keys (see `file-upload-security`).

## Command injection

```ts
import { execFile } from "node:child_process";
// Bad: exec(`convert ${userFile} out.png`)   (shell interprets ; | $( ) etc.)
// Good: no shell, arguments as an array, input validated
execFile("convert", [safePath, "out.png"], { timeout: 10_000 }, callback);
```

## Webhook signature verification

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhook(rawBody: Buffer, signatureHex: string | undefined, secret: string): boolean {
  if (!signatureHex) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signatureHex, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// Route must receive the RAW body:
router.post("/webhooks/payments", express.raw({ type: "application/json", limit: "1mb" }), (req, res) => {
  if (!verifyWebhook(req.body, req.get("X-Signature"), env.WEBHOOK_SECRET)) return res.sendStatus(401);
  // also reject old timestamps / replayed event IDs
  res.sendStatus(204);
});
```
Prefer the provider's SDK verifier (Stripe, GitHub, etc.) when available.

## Other essentials

- **Prototype pollution:** don't deep-merge untrusted objects into config; schema-validate first; avoid `obj[userKey] = value` with arbitrary keys (use `Map`).
- **ReDoS:** avoid complex regexes on unbounded user input; limit input length before regex.
- **JWT (if used):** verify signature with an explicit `algorithms: ["RS256"]` (or HS256) list, check `exp`, `iss`, `aud`; short lifetimes. Never trust a decoded-but-unverified token.
- **Error responses:** generic message + request ID in production; details only in logs.
- **Least-privilege infrastructure:** app DB user can't `DROP`; separate migration user; network-restricted DB.
- **Dependencies:** `npm audit --omit=dev` and CodeQL in CI (see `ci-cd-deployment`).

## Pre-release security review checklist

- [ ] Every route: validation → authentication → authorization (object-level) → business logic
- [ ] Tests prove cross-user access is denied
- [ ] All DB access parameterized; explicit field allowlists on writes
- [ ] helmet, CORS allowlist, body limits, `trust proxy` correct, `x-powered-by` off
- [ ] Rate limits on auth, uploads and expensive endpoints
- [ ] No outbound fetch of user URLs without SSRF guard; no user input in paths/shell
- [ ] Webhooks verified with raw body + timing-safe compare
- [ ] Production errors are generic; logs redact secrets/PII; security events logged
- [ ] Secrets from secret store; DB user least-privileged
- [ ] `npm audit` clean (or accepted with notes); dependencies up to date

## Related skills
`auth`, `input-validation`, `rate-limiting`, `hashing`, `file-upload-security`, `error-handling-logging`, `frontend-security`
