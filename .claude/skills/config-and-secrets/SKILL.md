---
name: config-and-secrets
description: Environment variables, configuration validation and secret management for frontend and backend. Use when adding an env var, setting up .env files, connecting a third-party API key, deploying to a new environment, or when a secret may have leaked.
---

# Config & Secrets

## Core rules

1. **Validate env at startup and fail fast.** A typo in `DATABASE_URL` should crash on boot, not at 2 a.m. on the first query.
2. **One source of truth.** Read `process.env` / `import.meta.env` in exactly one file (`config/env.ts`). Everything else imports the typed `env` object.
3. **Anything in the frontend bundle is public.** Vite exposes every `VITE_*` var, Next.js every `NEXT_PUBLIC_*` var, to anyone who opens DevTools. Never put secrets there. API keys that must stay secret are used only on the server.
4. **Never commit secrets.** `.env*` is in `.gitignore`; commit `.env.example` with dummy values and a comment for every variable.
5. **Separate per environment.** Different keys and databases for development, preview/staging and production. Never point local dev at production data.
6. **Least privilege.** Each key gets only the scopes it needs (read-only DB user for reporting, restricted API keys).
7. **Store production secrets in the platform's secret store** (Vercel/Render/Fly env settings, GitHub Actions secrets, AWS Secrets Manager, Doppler, 1Password). Not in Slack, docs or tickets.
8. **A leaked secret is rotated, not just deleted.** Removing it from Git does not remove it from history or forks.

## Backend: validated env

```ts
// server/src/config/env.ts
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 chars"),
  CORS_ORIGINS: z
    .string()
    .transform((s) => s.split(",").map((o) => o.trim()).filter(Boolean)),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Print variable names and problems only, never the values
  for (const issue of parsed.error.issues) {
    console.error(`Invalid env ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
```

## Frontend: validated, public-only env

```ts
// src/config/env.ts
import { z } from "zod";

const ClientEnvSchema = z.object({
  VITE_API_BASE_URL: z.string().min(1),
  VITE_SENTRY_DSN: z.string().optional(), // a DSN is designed to be public
});

export const env = ClientEnvSchema.parse(import.meta.env);
```

## .env.example (committed)

```bash
# Copy to .env and fill in. Never commit .env.
NODE_ENV=development
PORT=3000
# Postgres connection string for local dev
DATABASE_URL=postgres://app:app@localhost:5432/app_dev
REDIS_URL=redis://localhost:6379
# Generate with: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
SESSION_SECRET=change-me-to-a-long-random-string-xxxxxxxx
CORS_ORIGINS=http://localhost:5173
```

## .gitignore essentials

```gitignore
.env
.env.*
!.env.example
*.pem
*.key
```

## Secret scanning

- Turn on GitHub secret scanning and push protection for the repo.
- Optionally add `gitleaks` to pre-commit or CI:
  ```yaml
  - uses: gitleaks/gitleaks-action@v2
    env: { GITHUB_TOKEN: "${{ secrets.GITHUB_TOKEN }}" }
  ```

## If a secret leaks

1. **Rotate it immediately** at the provider (new key, revoke old).
2. Update it in every environment's secret store and redeploy.
3. Check provider logs for misuse during the exposure window.
4. Only then clean history if needed (`git filter-repo`), and tell the team to re-clone. Rotation is what actually fixes it.

## Anti-patterns

- `process.env.X` sprinkled across 40 files with `|| "default"` fallbacks hiding missing config.
- Calling a paid/secret third-party API directly from the browser. Proxy it through your backend.
- Sharing one admin API key across every service and environment.
- Logging `process.env` or the whole config object at startup.

## Checklist

- [ ] `config/env.ts` validates every variable with Zod and exits on failure
- [ ] No secrets behind `VITE_` / `NEXT_PUBLIC_`
- [ ] `.env.example` up to date and documented; `.env` git-ignored
- [ ] Separate secrets per environment; prod secrets only in the secret store
- [ ] Secret scanning / push protection enabled

## Related skills
`project-structure`, `backend-security`, `frontend-security`, `ci-cd-deployment`
