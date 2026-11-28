---
name: project-structure
description: Standard folder layout and module boundaries for React (Vite/Next.js) + Node/TypeScript projects. Use when scaffolding a new project, adding a new feature or backend module, deciding where a file belongs, or untangling imports between features.
---

# Project Structure

A predictable layout means anyone (human or AI agent) can find a file without asking. Organise by **feature**, not by file type, and keep dependency direction one-way.

## Core rules

1. **Feature-first.** Everything for one feature (UI, hooks, API calls, types, schemas, tests) lives in `features/<feature>/`. Shared code is promoted out only when a *second* feature needs it.
2. **One-way dependencies.** `app → features → shared (components, hooks, lib)`. Shared code never imports from a feature. Features never deep-import each other; they use the other feature's `index.ts` public API.
3. **Layered backend.** `route → controller → service → repository`. Each layer only calls the one below it.
   - Route: URL + middleware wiring only.
   - Controller: read validated input, call service, shape HTTP response.
   - Service: business rules and authorization checks. No `req`/`res`.
   - Repository: the only layer that talks to the database.
4. **Colocate tests** next to the code (`thing.ts` + `thing.test.ts`).
5. **Path aliases** (`@/features/...`) instead of `../../../`.
6. **Config is parsed once** in `config/env.ts` and imported everywhere else (see `config-and-secrets`).
7. **Shared contracts.** Zod schemas and types used by both client and server live in one place (`packages/shared` in a monorepo, or `shared/` folder) so validation never drifts.

## Frontend layout (React + Vite or Next.js)

```
src/
  app/                    # app shell: providers, router/layouts, global styles
    providers.tsx         # QueryClientProvider, ThemeProvider, ErrorBoundary
    router.tsx
  components/
    ui/                   # primitives (shadcn/ui or MUI wrappers): Button, Input, Dialog
    layout/               # Header, Footer, PageShell
  features/
    services/
      api/                # query keys, queryOptions, mutations (see query-handling)
      components/         # ServiceCard, ServiceList
      hooks/              # useServiceFilters
      schemas.ts          # zod schemas (or re-export from shared)
      types.ts
      index.ts            # public API: only export what other code may use
  hooks/                  # generic reusable hooks: useDebouncedValue, useMediaQuery
  lib/                    # framework-agnostic helpers: api-client.ts, cn.ts, format.ts
  config/                 # env.ts (client-safe vars only)
  test/                   # test setup, MSW handlers, factories
```

## Backend layout (Node + Express/Fastify/Hono)

```
server/src/
  config/env.ts
  modules/
    users/
      users.routes.ts
      users.controller.ts
      users.service.ts
      users.repository.ts
      users.schemas.ts
      users.service.test.ts
  middleware/             # auth.ts, validate.ts, rate-limit.ts, error-handler.ts, request-id.ts
  lib/                    # logger.ts, db.ts, cache.ts, errors.ts, crypto.ts
  jobs/                   # background workers (queues)
  app.ts                  # builds the app (no listen) -> importable by tests
  server.ts               # listen + graceful shutdown
```

Keeping `app.ts` separate from `server.ts` lets integration tests import the app without opening a port.

## Monorepo option (when front and back share code)

```
apps/web/        apps/api/
packages/shared/ # zod schemas, types, constants
packages/config/ # eslint, tsconfig, prettier presets
```
Use npm/pnpm workspaces. Only introduce this when you actually share code.

## Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Components | PascalCase file and export | `ServiceCard.tsx` |
| Hooks | camelCase, `use` prefix | `useDebouncedValue.ts` |
| Other files | kebab-case | `api-client.ts`, `users.service.ts` |
| Types/interfaces | PascalCase, no `I` prefix | `User`, `CreateUserInput` |
| Constants | SCREAMING_SNAKE | `MAX_UPLOAD_BYTES` |
| Booleans | `is/has/can/should` prefix | `isOpen`, `canEdit` |
| Event handler props | `on*`; handlers `handle*` | `onSelect` / `handleSelect` |

## tsconfig path alias

```jsonc
// tsconfig.json
{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }
```
```ts
// vite.config.ts
import path from "node:path";
export default defineConfig({ resolve: { alias: { "@": path.resolve(__dirname, "src") } } });
```

## Anti-patterns

- `utils.ts` with 60 unrelated functions. Split by domain (`format-date.ts`, `currency.ts`).
- `components/` folder holding feature-specific components. If only one feature uses it, it belongs in that feature.
- Barrel files (`index.ts`) in every folder. They slow builds and hide circular imports. Use them only at feature boundaries.
- Controllers that run SQL, or repositories that know about HTTP.

## Checklist

- [ ] New feature has its own folder with an `index.ts` public API
- [ ] No imports from `features/a/**` into `features/b/**` except via `features/a/index.ts`
- [ ] Backend module follows route → controller → service → repository
- [ ] `app.ts` and `server.ts` are separate
- [ ] Path alias configured in both TypeScript and bundler

## Related skills
`code-standards`, `config-and-secrets`, `component-building`, `api-design`
