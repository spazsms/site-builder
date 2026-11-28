---
name: error-handling-logging
description: Error handling, logging and observability across the stack - typed AppError hierarchy, central Express error handler with problem+json, operational vs programmer errors, React error boundaries and user-facing error states, structured logging with pino and redaction, request IDs, process-level handlers, graceful shutdown, health checks and error monitoring. Use when adding error handling to an endpoint or component, setting up logging/monitoring, or debugging production issues.
---

# Error Handling & Logging

## Core rules

1. **Distinguish operational errors from programmer errors.** Operational (validation failed, not found, timeout, rate limited) are expected: handle and respond. Programmer errors (undefined is not a function) are bugs: log, alert, return a generic 500, and fix the code.
2. **Throw typed errors; handle them in one place.** Services throw `AppError` subclasses; a single error middleware turns them into responses.
3. **Never leak internals.** No stack traces, SQL, file paths or library messages in production responses. Return a generic message + `requestId`.
4. **Never swallow errors.** No empty `catch {}`. Either handle meaningfully, add context and rethrow, or let it bubble.
5. **Structured JSON logs** (pino) with levels, a request ID on every line, and **redaction** of secrets and personal data.
6. **Log once, at the boundary.** Don't log-and-rethrow at every layer (duplicate noise). The error handler logs.
7. **Frontend: every async UI has an error state**, and error boundaries stop one broken widget from blanking the page.
8. **Monitor and alert** (Sentry or similar): unhandled exceptions, error-rate spikes, slow endpoints.
9. **Crash on unknown process-level errors**, then let the platform restart you; shut down gracefully on SIGTERM.

## Backend: error classes

```ts
// lib/errors.ts
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly expose = status < 500, // only expose messages for client errors
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(errors: { path: string; message: string }[]) {
    super(422, "VALIDATION_ERROR", "Validation failed", { errors });
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") { super(401, "UNAUTHORIZED", message); }
}
export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do this") { super(403, "FORBIDDEN", message); }
}
export class NotFoundError extends AppError {
  constructor(resource = "Resource") { super(404, "NOT_FOUND", `${resource} not found`); }
}
export class ConflictError extends AppError {
  constructor(message: string) { super(409, "CONFLICT", message); }
}
export class TooManyRequestsError extends AppError {
  constructor(public readonly retryAfterSec: number) { super(429, "RATE_LIMITED", "Too many requests"); }
}
```

## Backend: central error handler (problem+json)

```ts
// middleware/error-handler.ts
import type { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(new NotFoundError("Route"));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let appErr: AppError;
  if (err instanceof AppError) appErr = err;
  else if (err instanceof MulterError && err.code === "LIMIT_FILE_SIZE") appErr = new AppError(413, "PAYLOAD_TOO_LARGE", "File is too large");
  else if (err?.type === "entity.too.large") appErr = new AppError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  else if (err?.type === "entity.parse.failed") appErr = new AppError(400, "BAD_REQUEST", "Malformed JSON");
  else appErr = new AppError(500, "INTERNAL_ERROR", "Something went wrong", undefined, false);

  if (appErr.status >= 500) req.log.error({ err }, "unhandled error");
  else req.log.warn({ code: appErr.code, status: appErr.status }, appErr.message);

  if (appErr instanceof TooManyRequestsError) res.set("Retry-After", String(appErr.retryAfterSec));

  res
    .status(appErr.status)
    .type("application/problem+json")
    .json({
      type: `https://api.example.com/errors/${appErr.code.toLowerCase()}`,
      title: appErr.expose ? appErr.message : "Internal server error",
      status: appErr.status,
      code: appErr.code,
      ...(appErr.expose && appErr.details ? (appErr.details as object) : {}),
      requestId: req.id,
    });
};
```

## Backend: structured logging (pino + pino-http)

```ts
// lib/logger.ts
import pino from "pino";
import { pinoHttp } from "pino-http";
import { randomUUID } from "node:crypto";

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]',
      "*.password", "*.passwordHash", "*.token", "*.accessToken", "*.refreshToken", "*.secret",
    ],
    censor: "[REDACTED]",
  },
  ...(env.NODE_ENV === "development" && { transport: { target: "pino-pretty" } }),
});

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers["x-request-id"];
    const id = typeof incoming === "string" && incoming.length <= 100 ? incoming : randomUUID();
    res.setHeader("X-Request-Id", id);
    return id;
  },
  autoLogging: { ignore: (req) => req.url === "/health" },
});
```
Log levels: `error` (needs attention), `warn` (unexpected but handled), `info` (business events: user signed up, order placed), `debug` (dev diagnostics, off in prod). Log security events at `warn`: failed logins, permission denials, rate-limit hits, signature failures.

## Process-level safety and graceful shutdown

```ts
// server.ts
const server = buildApp().listen(env.PORT, () => logger.info({ port: env.PORT }, "server started"));

process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "unhandledRejection");
  process.exit(1);
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaughtException");
  process.exit(1);
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    logger.info({ signal }, "shutting down");
    server.close(async () => {
      await Promise.allSettled([db.end(), redis.quit()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref(); // force exit if draining hangs
  });
}
```

## Health checks

```ts
app.get("/health", (_req, res) => res.json({ status: "ok" }));             // liveness
app.get("/ready", async (_req, res) => {                                    // readiness
  try {
    await db.query("SELECT 1");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
```

## Frontend: error boundaries and error states

```tsx
import { ErrorBoundary } from "react-error-boundary";
import { QueryErrorResetBoundary } from "@tanstack/react-query";

export function SectionBoundary({ children }: { children: ReactNode }) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          onError={(error, info) => reportError(error, { componentStack: info.componentStack })}
          fallbackRender={({ resetErrorBoundary }) => (
            <div role="alert">
              <p>This section failed to load.</p>
              <button onClick={resetErrorBoundary}>Try again</button>
            </div>
          )}
        >
          {children}
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
```
- Put one boundary at the app root (full-page fallback) and one per major section/route.
- Query errors: render inline `ErrorState` with retry (see `component-building`). Mutation errors: toast or inline message using `toUserMessage(error)` (see `api-design`).
- Report to Sentry (or similar) with release version and request ID; scrub PII in `beforeSend`.

## Anti-patterns

- `catch (e) { console.log(e) }` and continuing as if nothing happened.
- `res.status(500).json({ error: err.message, stack: err.stack })` in production.
- Logging full request bodies (passwords, personal data) or `process.env`.
- String-concatenated logs (`"user " + id + " failed"`) instead of structured fields.
- Different error shapes from different endpoints.

## Checklist

- [ ] `AppError` hierarchy; services throw typed errors
- [ ] One error middleware producing problem+json with `requestId`; 404 handler
- [ ] No internals exposed for 5xx in production
- [ ] pino structured logs with request IDs and redaction; security events logged
- [ ] Process handlers + graceful shutdown; `/health` and `/ready`
- [ ] React error boundaries (root + sections); every query/mutation has an error state
- [ ] Error monitoring with alerts configured

## Related skills
`api-design`, `backend-security`, `component-building`, `testing`, `ci-cd-deployment`
