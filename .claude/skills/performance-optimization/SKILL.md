---
name: performance-optimization
description: Frontend and backend performance optimization - measuring with Core Web Vitals, Lighthouse, the React Profiler and bundle analysis; code splitting, images, fonts, re-render control, list virtualization, transitions; backend query, payload, concurrency, queue and compression tuning; performance budgets. Use when a page or endpoint feels slow, before a launch, when the bundle grows, or when Lighthouse/Core Web Vitals scores drop.
---

# Performance Optimization

**Measure → find the biggest bottleneck → fix → measure again.** Optimizing without a measurement usually makes code more complex and no faster.

## Targets

| Metric | Good | What it measures |
|---|---|---|
| LCP (Largest Contentful Paint) | ≤ 2.5 s | Loading: when the main content appears |
| INP (Interaction to Next Paint) | ≤ 200 ms | Responsiveness to clicks/taps/typing |
| CLS (Cumulative Layout Shift) | ≤ 0.1 | Visual stability |
| TTFB | ≤ 0.8 s | Server/CDN response time |
| API p95 latency | ≤ 300 ms for typical reads (set your own) | Backend speed |
| Initial JS (gzipped) | Start with a ≤ 200 KB budget | Download + parse cost |

Measure on a mid-range phone with throttled 4G, not just your laptop.

## Tools

- **Lighthouse / PageSpeed Insights** for lab scores; **real-user data** via `web-vitals` library or your host's analytics (Vercel Speed Insights).
- **React DevTools Profiler** ("Highlight updates when components render") to find wasted renders.
- **Bundle analysis:** `rollup-plugin-visualizer` (Vite) or `@next/bundle-analyzer`.
- **Backend:** request timing logs (pino-http `responseTime`), `EXPLAIN ANALYZE`, APM/tracing (OpenTelemetry, Sentry performance).

```ts
// vite.config.ts
import { visualizer } from "rollup-plugin-visualizer";
export default defineConfig({ plugins: [react(), visualizer({ filename: "stats.html", gzipSize: true })] });
```

## Frontend rules

1. **Split code by route** with `React.lazy` + `Suspense` (or the framework's automatic route splitting). Lazy-load heavy, below-the-fold or rarely used widgets (charts, editors, maps).
2. **Import narrowly.** `import { format } from "date-fns"`, MUI icons via path imports if your bundler doesn't tree-shake them; avoid whole-library imports (`lodash` → `lodash-es` per function or native code).
3. **Images:** modern formats (WebP/AVIF), correct dimensions, `width`/`height` (prevents CLS), `loading="lazy"` below the fold, `fetchpriority="high"` on the LCP image, `srcset`/`sizes` for responsive.
4. **Fonts:** self-host, subset, `font-display: swap`, preload the main font file, max 2 families.
5. **Keep state local** to limit re-render scope (see `state-management`). Read global stores with selectors.
6. **Memoize only when measured**, or let the **React Compiler** do it automatically. `React.memo`/`useMemo`/`useCallback` everywhere adds cost and noise.
7. **Virtualize long lists** (> ~100 rows) with TanStack Virtual.
8. **Keep interactions responsive:** debounce search input, `useTransition`/`useDeferredValue` for expensive re-renders, move heavy computation to a Web Worker.
9. **Avoid request waterfalls:** parallel queries, prefetch on hover/route, render-as-you-fetch (see `query-handling`).
10. **Reserve space** for async content (skeletons with fixed dimensions) to avoid layout shift.
11. **Third-party scripts** load `async`/`defer`, after interaction where possible; audit their cost.

### Route-level code splitting

```tsx
import { lazy, Suspense } from "react";

const ServicesPage = lazy(() => import("@/features/services/pages/ServicesPage"));
const AdminPage = lazy(() => import("@/features/admin/pages/AdminPage"));

<Suspense fallback={<PageSkeleton />}>
  <Routes>
    <Route path="/services" element={<ServicesPage />} />
    <Route path="/admin/*" element={<AdminPage />} />
  </Routes>
</Suspense>
```

### LCP hero image

```tsx
<img
  src="/images/hero-1280.webp"
  srcSet="/images/hero-640.webp 640w, /images/hero-1280.webp 1280w, /images/hero-1920.webp 1920w"
  sizes="100vw"
  width={1280}
  height={640}
  alt="Butuan City Hall at sunrise"
  fetchPriority="high"
  decoding="async"
/>
```

### Virtualized list

```tsx
import { useVirtualizer } from "@tanstack/react-virtual";

export function VirtualList<T>({ items, renderItem }: { items: T[]; renderItem: (item: T) => ReactNode }) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 72,
    overscan: 8,
  });
  return (
    <div ref={parentRef} style={{ height: 600, overflow: "auto" }}>
      <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((row) => (
          <div
            key={row.key}
            style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${row.start}px)` }}
          >
            {renderItem(items[row.index]!)}
          </div>
        ))}
      </div>
    </div>
  );
}
```

### Keep typing responsive

```tsx
const [query, setQuery] = useState("");
const deferredQuery = useDeferredValue(query);           // input updates immediately
const results = useMemo(() => filterBig(list, deferredQuery), [list, deferredQuery]); // heavy work lags behind
```

## Backend rules

1. **Database first:** most slow endpoints are slow queries. Fix N+1, add indexes, select fewer columns, paginate (see `query-handling`).
2. **Cache expensive reads** that tolerate staleness (see `caching`).
3. **Do independent I/O in parallel:** `await Promise.all([a(), b()])` instead of sequential awaits.
4. **Move slow work off the request path:** emails, image processing, reports, webhooks out → a queue (BullMQ, SQS, Inngest) + worker. Return `202 Accepted` with a job ID if the client needs to poll.
5. **Never block the event loop:** no `fs.*Sync`, `crypto.*Sync`, big `JSON.parse` or CPU loops in handlers. Use async APIs, streams, or worker threads.
6. **Stream large responses/files** instead of buffering into memory.
7. **Keep payloads small:** DTOs with only needed fields, pagination, compression (`gzip`/`br`, usually at the proxy/CDN; otherwise `compression` middleware).
8. **Connection pooling + keep-alive** for DB and outbound HTTP.
9. **Set timeouts** on every outbound call and DB statement so slowness doesn't cascade.
10. **Serve static and public content from a CDN.**

```ts
// Sequential: ~ a + b + c ms
const user = await getUser(id);
const services = await getServices();
const news = await getNews();

// Parallel: ~ max(a, b, c) ms
const [user, services, news] = await Promise.all([getUser(id), getServices(), getNews()]);
```

## Budgets in CI

- Lighthouse CI (`@lhci/cli`) on preview deployments with thresholds (e.g. performance ≥ 90, accessibility ≥ 95).
- `size-limit` to fail the build when the main bundle grows past the budget.

## Anti-patterns

- Wrapping every component in `memo` and every function in `useCallback` "for performance".
- Loading a 300 KB library for one helper.
- Unoptimized 4 MB PNG hero images.
- Fetching all records and filtering in JavaScript.
- Heavy work inside a request handler that could be a background job.

## Checklist

- [ ] Baseline measured (Lighthouse + real-user vitals + API p95)
- [ ] Routes code-split; heavy widgets lazy-loaded; bundle analyzed and within budget
- [ ] Images sized, modern format, lazy below the fold, LCP image prioritized
- [ ] Fonts self-hosted, subset, `swap`
- [ ] No wasted renders on key interactions (profiled); long lists virtualized
- [ ] No request waterfalls; prefetching on likely navigation
- [ ] Queries indexed and paginated; parallel I/O; slow work queued; timeouts everywhere
- [ ] CDN + compression + caching headers in place

## Related skills
`caching`, `query-handling`, `component-building`, `state-management`, `ci-cd-deployment`
