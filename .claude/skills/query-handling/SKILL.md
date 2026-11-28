---
name: query-handling
description: Handling queries on both sides of the stack - client data fetching with TanStack Query (query keys, queryOptions, domain hooks, mutations, invalidation, optimistic updates, pagination, prefetching, cancellation) and server database queries (parameterization, N+1, selecting columns, indexes, pagination, transactions, pooling, timeouts). Use when fetching or mutating API data in React, or writing/optimizing database queries.
---

# Query Handling

## Part A: Client data fetching (TanStack Query v5)

### Core rules

1. **All server state goes through TanStack Query.** No `useEffect` + `fetch` + `useState` in feature code.
2. **One query-key factory per feature.** Keys are hierarchical arrays so you can invalidate broadly or precisely.
3. **Define `queryOptions` once, reuse everywhere** (hooks, prefetching, loaders, `ensureQueryData`).
4. **Wrap in domain hooks** (`useServices`, `useService(id)`); components never call `useQuery` with raw keys.
5. **Set `staleTime` deliberately.** Default `0` refetches a lot; most content can be fresh for 30s-5min.
6. **Don't retry client errors** (4xx). Retry network/5xx a couple of times.
7. **Pass `signal`** to the HTTP client so unmounted or superseded requests are cancelled.
8. **Mutations invalidate (or update) exactly the affected keys.**
9. **Avoid waterfalls:** fetch independent data in parallel; prefetch on hover/route load.

### Setup

```ts
// src/app/query-client.ts
import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
    mutations: { retry: false },
  },
});
```

### Keys, options and hooks per feature

```ts
// features/services/api/services.queries.ts
import { queryOptions, useQuery, keepPreviousData } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export type ServiceFilters = { q?: string; category?: string; page?: number };

export const serviceKeys = {
  all: ["services"] as const,
  lists: () => [...serviceKeys.all, "list"] as const,
  list: (filters: ServiceFilters) => [...serviceKeys.lists(), filters] as const,
  details: () => [...serviceKeys.all, "detail"] as const,
  detail: (id: string) => [...serviceKeys.details(), id] as const,
};

export const serviceListOptions = (filters: ServiceFilters) =>
  queryOptions({
    queryKey: serviceKeys.list(filters),
    queryFn: ({ signal }) => api.get<Paginated<Service>>("/services", { params: filters, signal }),
    placeholderData: keepPreviousData, // no flash of empty list while paging
  });

export const serviceDetailOptions = (id: string) =>
  queryOptions({
    queryKey: serviceKeys.detail(id),
    queryFn: ({ signal }) => api.get<Service>(`/services/${id}`, { signal }),
    staleTime: 5 * 60_000,
  });

export const useServices = (filters: ServiceFilters) => useQuery(serviceListOptions(filters));
export const useService = (id: string | undefined) =>
  useQuery({ ...serviceDetailOptions(id ?? ""), enabled: !!id }); // dependent query
```

### Mutations with optimistic update and rollback

```ts
// features/services/api/services.mutations.ts
export function useUpdateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateServiceInput) => api.patch<Service>(`/services/${input.id}`, { body: input }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: serviceKeys.detail(input.id) });
      const previous = qc.getQueryData<Service>(serviceKeys.detail(input.id));
      qc.setQueryData<Service>(serviceKeys.detail(input.id), (old) => (old ? { ...old, ...input } : old));
      return { previous };
    },
    onError: (_err, input, ctx) => {
      if (ctx?.previous) qc.setQueryData(serviceKeys.detail(input.id), ctx.previous);
    },
    onSettled: (_data, _err, input) => {
      qc.invalidateQueries({ queryKey: serviceKeys.detail(input.id) });
      qc.invalidateQueries({ queryKey: serviceKeys.lists() });
    },
  });
}
```
For simple cases skip the optimistic part and just `invalidateQueries` in `onSuccess`.

### Prefetching and parallel queries

```tsx
// Prefetch on hover/focus so the detail page opens instantly
const qc = useQueryClient();
<Link to={`/services/${s.id}`} onMouseEnter={() => qc.prefetchQuery(serviceDetailOptions(s.id))}>
  {s.name}
</Link>

// Parallel, not sequential
const [services, officials] = useQueries({
  queries: [serviceListOptions({}), officialListOptions()],
});
```

### Infinite lists

```ts
export const useServiceFeed = (filters: ServiceFilters) =>
  useInfiniteQuery({
    queryKey: [...serviceKeys.lists(), "infinite", filters],
    queryFn: ({ pageParam, signal }) =>
      api.get<CursorPage<Service>>("/services", { params: { ...filters, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
```

### Client anti-patterns

- Copying query data into `useState` or a global store.
- Unstable keys (e.g. a new object with functions in it) or keys missing a variable the `queryFn` uses, which serves wrong cached data.
- `refetch()` after every mutation instead of targeted invalidation.
- Showing a spinner for background refetches. Use `isPending` for the first load, `isFetching` for a subtle indicator.

---

## Part B: Server database queries

### Core rules

1. **Always parameterize.** Never build SQL with string concatenation or template literals containing input. ORMs/query builders do this for you; raw SQL uses placeholders.
2. **Only the repository layer runs queries** (see `project-structure`).
3. **Select only the columns you need.** Never return `password_hash` or internal fields to the controller; map to a DTO.
4. **Kill N+1 queries.** Use joins / `include` / batched `WHERE id IN (...)` / DataLoader.
5. **Paginate every list.** Enforce a max page size server-side (e.g. 100). Prefer cursor (keyset) pagination for large or live tables.
6. **Index for your access patterns:** columns in `WHERE`, `JOIN`, `ORDER BY`; composite index order matters. Check with `EXPLAIN ANALYZE`.
7. **Transactions for multi-step writes** that must succeed or fail together.
8. **Use a connection pool** sized for your DB and instance count; in serverless use the provider's pooler.
9. **Set statement timeouts** so one bad query can't take the API down.
10. **Schema changes go through versioned migrations**, committed to Git, run in CI/CD (never hand-edit prod).
11. **Scope by owner/tenant in the query itself** (`WHERE id = $1 AND owner_id = $2`); see `backend-security`.

### Parameterized queries

```ts
// Bad: SQL injection
await db.query(`SELECT * FROM users WHERE email = '${email}'`);

// Good: placeholders (node-postgres)
const { rows } = await db.query(
  "SELECT id, name, email, role FROM users WHERE email = $1",
  [email],
);

// Good: ORM (Prisma) with explicit select
const user = await prisma.user.findUnique({
  where: { email },
  select: { id: true, name: true, email: true, role: true },
});
```
Raw SQL in an ORM: use the tagged/parameterized form (`prisma.$queryRaw\`... ${value}\``, Drizzle `sql\`...\``), never `$queryRawUnsafe` with input.

### N+1 fix

```ts
// Bad: 1 query for offices + 1 query per office
const offices = await prisma.office.findMany();
for (const o of offices) o.services = await prisma.service.findMany({ where: { officeId: o.id } });

// Good: one round trip
const offices = await prisma.office.findMany({
  select: { id: true, name: true, services: { select: { id: true, name: true } } },
});
```

### Keyset (cursor) pagination

```sql
-- index: CREATE INDEX idx_services_created ON services (created_at DESC, id DESC);
SELECT id, name, created_at
FROM services
WHERE (created_at, id) < ($1, $2)       -- cursor from the last row of the previous page
ORDER BY created_at DESC, id DESC
LIMIT $3;                               -- clamp to <= 100 in code
```
Offset pagination (`OFFSET 10000`) gets slower the deeper you go and skips/duplicates rows when data changes.

### Transactions

```ts
await prisma.$transaction(async (tx) => {
  const order = await tx.order.create({ data: { userId, total } });
  await tx.inventory.update({ where: { sku }, data: { quantity: { decrement: 1 } } });
  await tx.auditLog.create({ data: { action: "order.created", orderId: order.id, userId } });
});
```

### Pool and timeouts (node-postgres)

```ts
import { Pool } from "pg";
export const db = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 10_000,
});
```

### Reading a query plan

```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT ... ;
```
Red flags: `Seq Scan` on a large table with a selective filter (missing index), huge `rows` estimates vs actual (run `ANALYZE`), `Sort` spilling to disk.

## Checklist

- [ ] Client: query-key factory + `queryOptions` + domain hooks per feature
- [ ] Client: `staleTime` chosen, 4xx not retried, `signal` passed
- [ ] Client: mutations invalidate targeted keys; loading/error states handled
- [ ] Server: all queries parameterized; explicit column selection; DTO mapping
- [ ] Server: no N+1; lists paginated with a max page size
- [ ] Server: indexes match filters/sorts; slow queries checked with EXPLAIN
- [ ] Server: transactions for multi-writes; pool + statement timeout configured; migrations versioned

## Related skills
`api-design`, `caching`, `state-management`, `backend-security`, `performance-optimization`
