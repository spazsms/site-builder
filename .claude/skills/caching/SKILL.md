---
name: caching
description: Caching strategy across layers - HTTP Cache-Control and ETags, CDN/edge caching with stale-while-revalidate, client query cache, server in-memory and Redis cache-aside, cache keys, TTLs with jitter, invalidation on writes, stampede protection, and what must never be cached. Use when an endpoint or page is slow or expensive, when configuring static asset/CDN headers, or when adding Redis to a backend.
---

# Caching

> There are only two hard things in computer science: cache invalidation and naming things.

Cache only what you've measured as slow or expensive, and always know how each cached value becomes fresh again.

## The layers (closest to the user first)

| Layer | What | Tool |
|---|---|---|
| Browser HTTP cache | Static assets, public GET responses | `Cache-Control`, `ETag` |
| CDN / edge | Static files, public pages and API responses | `s-maxage`, `stale-while-revalidate`, Vercel/Cloudflare |
| Client data cache | API data in the SPA | TanStack Query `staleTime`/`gcTime` (see `query-handling`) |
| Server in-process | Tiny, hot, rarely changing data (config, lookups) | `lru-cache` |
| Server shared | Expensive queries, third-party API results, sessions, rate limits | Redis / Valkey / Upstash |
| Database | Repeated heavy aggregations | Materialized views, summary tables, indexes |

## Core rules

1. **Measure first.** Cache because a query/page is demonstrably slow or costly, not "just in case".
2. **Every cache entry has a TTL** and a clear invalidation path. Add **jitter** to TTLs so keys don't expire together.
3. **Cache keys include every input that changes the output:** resource, ID, query params, locale, tenant, user (if personalized), and a version prefix (`v1:`).
4. **Never put personalized or sensitive responses in shared caches.** Use `Cache-Control: private` or `no-store`. Auth pages and API responses with personal data: `no-store`.
5. **Invalidate on write:** after a successful update, delete (don't update) the affected keys. Delete lists that contain the item too.
6. **Protect against stampedes:** single-flight concurrent misses, and use `stale-while-revalidate` where possible.
7. **Static assets with content hashes are immutable** (`max-age=31536000, immutable`); `index.html` is never long-cached.
8. **Cache failures must not break the app.** If Redis is down, fall back to the source (with a log/alert).
9. **Cache `null`/not-found briefly** (negative caching) to stop repeated misses hammering the DB.
10. **Watch hit rate, memory and evictions.** A cache with a low hit rate is just extra latency.

## Cache-Control cheat sheet

| Resource | Header |
|---|---|
| Hashed static assets (`/assets/app.3f9a1c.js`) | `public, max-age=31536000, immutable` |
| `index.html` / SPA shell | `no-cache` (revalidate every time with ETag) |
| Public API data that changes occasionally | `public, max-age=60, s-maxage=300, stale-while-revalidate=600` |
| Per-user API data | `private, no-cache` (or `private, max-age=0`) |
| Auth, account, payment, anything sensitive | `no-store` |
| User-uploaded private files (signed URL) | `private, max-age=<= URL expiry>` |

Vite and Next.js already emit hashed asset filenames; Vercel sets immutable caching for them automatically. Verify with DevTools → Network.

```ts
// Express: set headers per route
router.get("/public/services", async (_req, res) => {
  res.set("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
  res.json({ data: await servicesService.listPublic() });
});
router.get("/me", requireAuth, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ data: toMeDto(req.user!) });
});
```
Express sends weak `ETag`s by default, so clients get `304 Not Modified` for unchanged bodies. If responses vary by a header (e.g. `Accept-Language`), send `Vary: Accept-Language`.

## Redis cache-aside helper with single-flight

```ts
// lib/cache.ts
import { redis } from "./redis"; // ioredis
import { logger } from "./logger";

const inflight = new Map<string, Promise<unknown>>();
const NULL_SENTINEL = "__null__";

export async function cached<T>(
  key: string,
  ttlSec: number,
  load: () => Promise<T | null>,
): Promise<T | null> {
  try {
    const hit = await redis.get(key);
    if (hit !== null) return hit === NULL_SENTINEL ? null : (JSON.parse(hit) as T);
  } catch (err) {
    logger.warn({ err, key }, "cache read failed; falling back to source");
    return load();
  }

  const existing = inflight.get(key) as Promise<T | null> | undefined;
  if (existing) return existing; // collapse concurrent misses in this process

  const promise = (async () => {
    try {
      const value = await load();
      const ttl = value === null ? Math.min(ttlSec, 30) : ttlSec + Math.floor(Math.random() * ttlSec * 0.1);
      await redis
        .set(key, value === null ? NULL_SENTINEL : JSON.stringify(value), "EX", ttl)
        .catch((err) => logger.warn({ err, key }, "cache write failed"));
      return value;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise);
  return promise;
}

export const invalidate = (...keys: string[]) => (keys.length ? redis.del(...keys) : Promise.resolve(0));
```

### Using it in a service

```ts
const keys = {
  service: (id: string) => `v1:service:${id}`,
  publicList: (category: string) => `v1:services:public:${category}`,
};

export const servicesService = {
  getById: (id: string) => cached(keys.service(id), 300, () => servicesRepo.findById(id)),

  listPublic: (category = "all") =>
    cached(keys.publicList(category), 120, () => servicesRepo.listPublished({ category })),

  async update(user: AuthUser, id: string, input: UpdateServiceInput) {
    const updated = await servicesRepo.update(id, input);
    await invalidate(keys.service(id), keys.publicList("all"), keys.publicList(updated.category));
    return updated;
  },
};
```
For lists with many filter combinations, use a **version key** (`v1:services:ver`) included in every list key; bump it on any write instead of deleting every combination.

## In-process cache for tiny hot data

```ts
import { LRUCache } from "lru-cache";
const settingsCache = new LRUCache<string, SiteSettings>({ max: 100, ttl: 60_000 });
```
Each instance has its own copy, so use it only where a short staleness window is fine.

## Frontend caching

- TanStack Query: set `staleTime` per data type (static content minutes, live data seconds); invalidate on mutations (see `query-handling`).
- Prefetch likely next pages; `placeholderData` for smooth pagination.
- Clear the query cache on logout (`queryClient.clear()`).
- Service workers/PWA caching only when offline support is a real requirement.

## Never cache (in shared caches)

- Responses that contain personal data, tokens, CSRF tokens or `Set-Cookie`
- Authorization decisions without the user/role in the key
- Error responses for long durations (5xx should not be cached at the CDN beyond seconds)

## Checklist

- [ ] Slow path measured before adding a cache
- [ ] Correct `Cache-Control` on assets, HTML, public API, private API, sensitive routes
- [ ] Redis keys versioned and include all output-affecting inputs; TTL + jitter
- [ ] Writes invalidate affected keys (or bump a version key)
- [ ] Single-flight / stale-while-revalidate for hot keys; negative caching for misses
- [ ] Cache outage falls back to source; hit rate monitored
- [ ] Nothing personalized or sensitive in shared caches

## Related skills
`performance-optimization`, `query-handling`, `api-design`, `backend-security`
