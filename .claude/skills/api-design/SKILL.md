---
name: api-design
description: Designing and consuming HTTP APIs - REST resource naming, methods and status codes, consistent success and error envelopes (RFC 9457 problem details), versioning, pagination/filtering, idempotency, CORS, timeouts, and a single typed fetch client on the frontend. Use when creating or changing an API endpoint, integrating a third-party API, or writing the frontend API client.
---

# API Design & Handling

## Part A: Building APIs (server)

### Core rules

1. **Resources are plural nouns; HTTP methods are the verbs.** `GET /api/v1/services/:id`, not `/getService`.
2. **Use the right status codes** (table below). Never `200` with `{ success: false }`.
3. **One success shape and one error shape** for the whole API.
4. **Validate every input at the edge** (body, params, query, headers) with a schema (see `input-validation`).
5. **Authenticate, then authorize every request**, including object ownership (see `auth`, `backend-security`).
6. **Return DTOs, never raw DB rows.** Explicitly map fields so internal columns never leak.
7. **Version from day one:** `/api/v1`. Breaking changes go to `/v2`; additive changes don't need a new version.
8. **Paginate every collection** with a server-enforced max page size.
9. **Idempotency for unsafe retries:** `PUT`/`DELETE` are idempotent by design; for `POST` that creates payments/orders accept an `Idempotency-Key` header.
10. **Rate limit** (see `rate-limiting`), set body size limits, and time out slow work.
11. **Every response carries a request ID** (`X-Request-Id`) that also appears in logs.
12. **Document with OpenAPI** (generated from schemas where possible, e.g. `zod-to-openapi`).

### Methods and status codes

| Method | Use | Success |
|---|---|---|
| GET | Read | 200 |
| POST | Create / action | 201 + `Location` header (create), 200/202 (action) |
| PUT | Replace | 200 / 204 |
| PATCH | Partial update | 200 |
| DELETE | Remove | 204 |

| Code | Meaning |
|---|---|
| 400 | Malformed request (bad JSON) |
| 401 | Not authenticated |
| 403 | Authenticated but not allowed |
| 404 | Not found, **or** exists but caller may not know it exists |
| 409 | Conflict (duplicate, version mismatch) |
| 413 | Payload too large |
| 415 | Unsupported media type |
| 422 | Validation failed |
| 429 | Rate limited (+ `Retry-After`) |
| 500 | Unexpected server error (no internals in body) |
| 503 | Temporarily unavailable / maintenance |

### Response shapes

```jsonc
// Success: single resource
{ "data": { "id": "svc_123", "name": "Business Permit" } }

// Success: collection
{ "data": [ ... ], "meta": { "nextCursor": "eyJpZCI6...", "limit": 20 } }

// Error: RFC 9457 problem details, Content-Type: application/problem+json
{
  "type": "https://api.example.com/errors/validation",
  "title": "Validation failed",
  "status": 422,
  "detail": "One or more fields are invalid.",
  "code": "VALIDATION_ERROR",
  "errors": [{ "path": "email", "message": "Invalid email" }],
  "requestId": "b7f3c1..."
}
```

### URL conventions

```
GET    /api/v1/offices/:officeId/services?category=permits&limit=20&cursor=...
GET    /api/v1/services?q=permit&sort=-createdAt
POST   /api/v1/services
PATCH  /api/v1/services/:id
DELETE /api/v1/services/:id
POST   /api/v1/services/:id/publish        # action that isn't CRUD
```
kebab-case paths, camelCase JSON fields, ISO-8601 UTC timestamps, string IDs.

### Express route → controller → service (wiring)

```ts
// modules/services/services.routes.ts
const router = Router();
router.get("/", validate(ListServicesQuery, "query"), servicesController.list);
router.post("/", requireAuth, requireRole("editor"), validate(CreateServiceBody), servicesController.create);
router.patch("/:id", requireAuth, validate(IdParams, "params"), validate(UpdateServiceBody), servicesController.update);
export default router;

// modules/services/services.controller.ts
export const servicesController = {
  async list(_req: Request, res: Response) {
    const page = await servicesService.list(res.locals.query);
    res.json({ data: page.items.map(toServiceDto), meta: { nextCursor: page.nextCursor } });
  },
  async create(req: Request, res: Response) {
    const created = await servicesService.create(req.user!, res.locals.body);
    res.status(201).location(`/api/v1/services/${created.id}`).json({ data: toServiceDto(created) });
  },
  // ...
};

// DTO mapper: the only fields the outside world sees
export const toServiceDto = (s: ServiceRow) => ({
  id: s.id, name: s.name, category: s.category, createdAt: s.createdAt.toISOString(),
});
```
Express 5 forwards rejected promises from async handlers to the error handler automatically; on Express 4 wrap handlers or use `express-async-errors`.

### CORS

```ts
app.use(cors({ origin: env.CORS_ORIGINS, credentials: true, maxAge: 600 })); // explicit allowlist, never "*" with credentials
```

---

## Part B: Consuming APIs (frontend client)

### Core rules

1. **One HTTP client module** (`lib/api-client.ts`). No raw `fetch` scattered in components.
2. **Base URL from validated env.** Credentials/cookies handled in one place.
3. **Timeout every request** and support cancellation (`AbortSignal`).
4. **Throw a typed `ApiError`** for non-2xx so the query layer and UI can branch on `status`/`code`.
5. **Retries live in the query layer** (TanStack Query), not in the client.
6. **Validate responses from APIs you don't control** with Zod before trusting them.
7. **Third-party secret APIs are called from your backend**, never directly from the browser.

### lib/api-client.ts

```ts
import { env } from "@/config/env";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Params = Record<string, string | number | boolean | undefined | null>;
type RequestOptions = {
  params?: Params;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
};

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(`${env.VITE_API_BASE_URL}${path}`, window.location.origin);
  for (const [k, v] of Object.entries(opts.params ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }

  const signals = [AbortSignal.timeout(opts.timeoutMs ?? 15_000)];
  if (opts.signal) signals.push(opts.signal);

  const hasBody = opts.body !== undefined;
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    body: hasBody ? JSON.stringify(opts.body) : undefined,
    signal: AbortSignal.any(signals),
  });

  if (res.status === 204) return undefined as T;

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      payload?.code ?? "UNKNOWN_ERROR",
      payload?.detail ?? payload?.title ?? res.statusText,
      payload,
    );
  }
  return (payload?.data ?? payload) as T; // unwrap { data }
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  post: <T>(path: string, opts?: RequestOptions) => request<T>("POST", path, opts),
  put: <T>(path: string, opts?: RequestOptions) => request<T>("PUT", path, opts),
  patch: <T>(path: string, opts?: RequestOptions) => request<T>("PATCH", path, opts),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
};
```
For paginated endpoints that return `meta`, add a variant that returns the full `{ data, meta }` envelope.

### Validating an external API response

```ts
const WeatherSchema = z.object({ temp: z.number(), condition: z.string() });
const raw = await api.get<unknown>("/weather/butuan");
const weather = WeatherSchema.parse(raw); // throws early with a clear error if the contract changed
```

### Mapping errors to user messages

```ts
export function toUserMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Please sign in again.";
    if (error.status === 403) return "You don't have access to this.";
    if (error.status === 404) return "We couldn't find that.";
    if (error.status === 429) return "Too many requests. Please wait a moment.";
    if (error.status >= 500) return "Something went wrong on our side. Please try again.";
    return error.message;
  }
  if (error instanceof DOMException && error.name === "TimeoutError") return "The request timed out.";
  return "Network error. Check your connection.";
}
```

## Checklist

- [ ] RESTful paths, correct methods and status codes, `/api/v1` prefix
- [ ] Consistent `{ data, meta }` success and problem+json error shapes with `requestId`
- [ ] Inputs validated; authz checked; DTOs returned
- [ ] Collections paginated with max limit; idempotency key on critical POSTs
- [ ] CORS allowlist; body size limits; rate limits
- [ ] Frontend uses the single typed client with timeout, cancellation and `ApiError`
- [ ] OpenAPI docs updated

## Related skills
`input-validation`, `error-handling-logging`, `query-handling`, `auth`, `rate-limiting`, `backend-security`
