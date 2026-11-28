---
name: auth
description: Authentication and authorization - choosing an auth approach, session cookies vs JWT, login/logout/session lifecycle, password policy, MFA, password reset and email verification tokens, account enumeration, RBAC/permission checks in middleware and services, and frontend route guards. Use when building login, signup, password reset, roles/permissions, protected routes, or API keys.
---

# Authentication & Authorization

- **Authentication**: *who are you?* (login, sessions, tokens)
- **Authorization**: *what may you do?* (roles, permissions, ownership)

## Core rules

1. **Don't hand-roll auth.** Use a proven library or provider (e.g. Auth.js, Better Auth, Passport + express-session, Clerk, Supabase Auth, Keycloak, Cognito). Your job is configuring it correctly.
2. **Prefer server-side sessions in httpOnly cookies** for first-party web apps. Revocation is instant and tokens never touch JavaScript. Use JWTs when you genuinely need stateless verification across services, and keep them short-lived.
3. **Cookie flags:** `HttpOnly; Secure; SameSite=Lax` (or `Strict`), `Path=/`, the `__Host-` name prefix, sensible `Max-Age`.
4. **Regenerate the session ID on login** and privilege change (prevents session fixation). **Destroy it server-side on logout.**
5. **Hash passwords with Argon2id or bcrypt** (see `hashing`). Never store or log plaintext.
6. **Password policy (NIST SP 800-63B style):** minimum length (at least 8; 15 if the password is the only factor), allow at least 64 chars and all characters including spaces, block known-breached/common passwords, **no** forced composition rules or periodic rotation.
7. **Offer MFA** (TOTP or passkeys/WebAuthn); require it for admin accounts.
8. **Throttle login, signup, reset and OTP endpoints** by IP *and* by account (see `rate-limiting`).
9. **Don't reveal whether an account exists.** Same message and similar timing for "wrong password" and "no such user"; reset requests always answer "If that email exists, we sent a link."
10. **One-time tokens** (reset, verify, invite, magic link): ≥ 32 random bytes, stored **hashed**, single-use, short expiry (15-60 min), invalidated after password change.
11. **Authorization is deny-by-default and enforced on the server**, in middleware (role/permission) *and* in services (ownership). Frontend guards only hide UI.
12. **Centralize permission logic** in one policy module instead of `if (user.role === "admin")` scattered everywhere.
13. **Re-authenticate for sensitive actions** (change email/password, delete account, view secrets).

## Session cookie configuration (express-session example)

```ts
import session from "express-session";
import { RedisStore } from "connect-redis";

app.use(
  session({
    store: new RedisStore({ client: redis }),
    name: "__Host-sid",
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 1000 * 60 * 60 * 8 },
  }),
);
```

## Login flow

```ts
// modules/auth/auth.service.ts
const DUMMY_HASH = await argon2.hash("dummy-password-for-timing"); // computed once at startup

export async function login(email: string, password: string) {
  const user = await usersRepo.findByEmail(email.trim().toLowerCase());
  // Always run a verify so response time doesn't reveal whether the user exists
  const ok = await argon2.verify(user?.passwordHash ?? DUMMY_HASH, password);
  if (!user || !ok) throw new UnauthorizedError("Invalid email or password");
  if (user.status !== "active") throw new UnauthorizedError("Invalid email or password");
  return user;
}

// modules/auth/auth.controller.ts
async function loginHandler(req: Request, res: Response, next: NextFunction) {
  const { email, password } = res.locals.body;     // validated by schema
  await loginLimiter.consume(req, email);          // see rate-limiting
  const user = await authService.login(email, password);
  await loginLimiter.reset(email);
  req.session.regenerate((err) => {                // new session ID: prevents fixation
    if (err) return next(err);
    req.session.userId = user.id;
    res.json({ data: { id: user.id, name: user.name, role: user.role } });
  });
}

async function logoutHandler(req: Request, res: Response) {
  req.session.destroy(() => {
    res.clearCookie("__Host-sid", { path: "/" });
    res.sendStatus(204);
  });
}
```

## Middleware: authenticate and require permission

```ts
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const userId = req.session.userId;
  if (!userId) return next(new UnauthorizedError());
  const user = await usersRepo.findAuthUser(userId); // id, role, status only
  if (!user || user.status !== "active") return next(new UnauthorizedError());
  req.user = user;
  next();
}

export const requirePermission =
  (permission: Permission) => (req: Request, _res: Response, next: NextFunction) =>
    req.user && can(req.user, permission) ? next() : next(new ForbiddenError());
```

## Central policy (RBAC with room for ownership rules)

```ts
// lib/permissions.ts
export type Role = "viewer" | "editor" | "admin";
export type Permission =
  | "service:read" | "service:create" | "service:update" | "service:delete"
  | "user:manage";

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  viewer: ["service:read"],
  editor: ["service:read", "service:create", "service:update"],
  admin: ["service:read", "service:create", "service:update", "service:delete", "user:manage"],
};

export function can(user: { role: Role }, permission: Permission): boolean {
  return ROLE_PERMISSIONS[user.role].includes(permission);
}

// Ownership/attribute rules live next to the resource's service:
export function canEditApplication(user: AuthUser, app: { ownerId: string; status: string }) {
  if (can(user, "service:update")) return true;
  return app.ownerId === user.id && app.status === "draft";
}
```

## One-time tokens (password reset)

```ts
import { randomBytes, createHash } from "node:crypto";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createResetToken(userId: string) {
  const token = randomBytes(32).toString("base64url");            // sent by email only
  await resetTokensRepo.create({
    userId,
    tokenHash: sha256(token),                                      // only the hash is stored
    expiresAt: new Date(Date.now() + 30 * 60_000),
  });
  return token;
}

export async function consumeResetToken(token: string, newPassword: string) {
  const record = await resetTokensRepo.findValidByHash(sha256(token)); // not used, not expired
  if (!record) throw new BadRequestError("This link is invalid or has expired");
  await usersRepo.updatePassword(record.userId, await hashPassword(newPassword));
  await resetTokensRepo.markUsed(record.id);
  await sessionsRepo.revokeAllForUser(record.userId);               // log out everywhere
}
```

## If you use JWTs

- Access token: 5-15 min, sent as httpOnly cookie (web) or in memory (SPA calling third-party).
- Refresh token: httpOnly cookie scoped to the refresh path, **rotated on every use**, stored hashed server-side with reuse detection (reuse → revoke the whole family).
- Verify with an explicit algorithm list and check `exp`, `iss`, `aud`. Never put secrets or PII in the payload (it's only base64).

## API keys (machine clients)

- Generate 32+ random bytes with a recognizable prefix (`sk_live_...`), show once, store the SHA-256 hash, allow multiple keys per client, support revocation and expiry, scope permissions, rate limit per key.

## Frontend

```tsx
// Route guard = UX only. The API still returns 401/403.
function ProtectedRoute({ children, permission }: { children: ReactNode; permission?: Permission }) {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();
  if (isPending) return <PageSkeleton />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (permission && !can(user, permission)) return <Forbidden />;
  return <>{children}</>;
}
```
On 401 from any request: clear cached user data and redirect to login (validate `next` with `safeRedirectPath`, see `frontend-security`).

## Checklist

- [ ] Proven auth library/provider; sessions in `__Host-` httpOnly Secure SameSite cookies
- [ ] Session regenerated on login; destroyed on logout; all sessions revoked on password reset
- [ ] Argon2id/bcrypt; breached-password check; length-based policy
- [ ] Login/reset/OTP rate limited by IP and account; generic error messages; timing-safe
- [ ] Reset/verify tokens random, hashed, single-use, short-lived
- [ ] Permissions centralized; middleware + service-level ownership checks; tests for 401/403
- [ ] MFA available (required for admins); re-auth for sensitive actions

## Related skills
`hashing`, `rate-limiting`, `backend-security`, `frontend-security`, `input-validation`
