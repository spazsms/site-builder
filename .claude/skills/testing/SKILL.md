---
name: testing
description: Testing strategy and patterns for React + Node/TypeScript - the testing trophy, Vitest unit tests, React Testing Library component tests, MSW network mocking, hook tests, Supertest API integration tests against a real test database, Playwright end-to-end tests, security/authorization tests, and coverage guidance. Use when writing or reviewing tests, setting up a test stack for a new project, or fixing a bug (every fix gets a regression test).
---

# Testing

Tests exist so you can change code without fear. Test **behaviour users and callers rely on**, not implementation details.

## The testing trophy (where to spend effort)

```
        E2E (Playwright)          few: critical user journeys only
     Integration (most value)     components with real hooks + mocked network; API + real test DB
   Unit                           pure functions, hooks, utilities, policies
 Static                           TypeScript strict + ESLint (free, always on)
```

## Core rules

1. **Test behaviour, not implementation.** Assert on what the user sees or what the API returns, not on internal state or which function was called.
2. **Query the DOM like a user:** `getByRole`, `getByLabelText`, `getByText`. Avoid `getByTestId` unless nothing else works. (This also enforces accessibility.)
3. **Mock the network, not your modules.** Use MSW for HTTP in frontend tests; avoid `vi.mock` of your own hooks/components.
4. **API integration tests hit a real database** (Docker Postgres / Testcontainers), reset between tests. Mocked repositories hide real bugs.
5. **Deterministic tests:** fake timers for time, fixed seeds, no real external network, no test order dependence.
6. **Every bug fix includes a regression test** that fails before the fix.
7. **Security behaviour is tested:** 401 without auth, 403 for wrong role, 404 for another user's resource, 422 for invalid input, 429 when limits are hit.
8. **Arrange-Act-Assert**, one behaviour per test, descriptive names (`"shows an error when the email is invalid"`).
9. **Coverage is a signal, not a goal.** Aim high (~80%) on business logic, policies and utilities; don't chase 100% on glue code.
10. **Tests run in CI on every PR** and block merging when red (see `ci-cd-deployment`).

## Stack

| Layer | Tool |
|---|---|
| Runner | Vitest (`environment: "jsdom"` for components) |
| Components/hooks | @testing-library/react, @testing-library/user-event, @testing-library/jest-dom |
| Network mocks | MSW (Mock Service Worker) |
| API | Supertest against `buildApp()` |
| DB | Docker Postgres or Testcontainers; migrations run before tests |
| E2E | Playwright (+ @axe-core/playwright for a11y) |

```ts
// vitest.config.ts (frontend)
export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], globals: true },
});

// src/test/setup.ts
import "@testing-library/jest-dom/vitest";
import { server } from "./msw-server";
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

## Unit test: pure logic

```ts
import { can } from "@/lib/permissions";

describe("can", () => {
  it("lets editors update services", () => {
    expect(can({ role: "editor" }, "service:update")).toBe(true);
  });
  it("does not let editors delete services", () => {
    expect(can({ role: "editor" }, "service:delete")).toBe(false);
  });
});
```

## Component test with MSW and a fresh QueryClient

```tsx
// src/test/render.tsx
export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    user: userEvent.setup(),
    ...render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>),
  };
}
```

```tsx
// features/contact/components/ContactForm.test.tsx
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw-server";

it("submits the form and shows a success message", async () => {
  server.use(http.post("*/api/v1/messages", () => HttpResponse.json({ data: { id: "m1" } }, { status: 201 })));
  const { user } = renderWithProviders(<ContactForm />);

  await user.type(screen.getByLabelText(/name/i), "Juan Dela Cruz");
  await user.type(screen.getByLabelText(/email/i), "juan@example.com");
  await user.selectOptions(screen.getByLabelText(/subject/i), "permits");
  await user.type(screen.getByLabelText(/message/i), "How do I renew my business permit?");
  await user.click(screen.getByRole("button", { name: /send/i }));

  expect(await screen.findByText(/message sent/i)).toBeInTheDocument();
});

it("shows a validation error for an invalid email", async () => {
  const { user } = renderWithProviders(<ContactForm />);
  await user.type(screen.getByLabelText(/email/i), "not-an-email");
  await user.click(screen.getByRole("button", { name: /send/i }));
  expect(await screen.findByText(/enter a valid email/i)).toBeInTheDocument();
});
```

## API integration test (Supertest + real test DB)

```ts
// modules/applications/applications.routes.test.ts
import request from "supertest";
import { buildApp } from "@/app";

const app = buildApp();

beforeEach(async () => { await resetDatabase(); });

describe("GET /api/v1/applications/:id", () => {
  it("returns 401 without a session", async () => {
    await request(app).get("/api/v1/applications/123").expect(401);
  });

  it("returns 404 for another user's application (no IDOR)", async () => {
    const alice = await createUser();
    const bob = await createUser();
    const bobsApp = await createApplication({ ownerId: bob.id });
    const agent = await loginAs(app, alice);           // supertest agent keeps the cookie
    await agent.get(`/api/v1/applications/${bobsApp.id}`).expect(404);
  });

  it("returns the owner's application", async () => {
    const alice = await createUser();
    const mine = await createApplication({ ownerId: alice.id });
    const agent = await loginAs(app, alice);
    const res = await agent.get(`/api/v1/applications/${mine.id}`).expect(200);
    expect(res.body.data).toMatchObject({ id: mine.id });
    expect(res.body.data).not.toHaveProperty("ownerPasswordHash");
  });
});

it("returns 422 with field errors for invalid input", async () => {
  const res = await request(app).post("/api/v1/messages").send({ email: "bad" }).expect(422);
  expect(res.body.code).toBe("VALIDATION_ERROR");
  expect(res.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ path: "email" })]));
});
```

Use **factories** (`createUser({ role: "editor" })`) with sensible defaults instead of large shared fixtures.

## E2E smoke test (Playwright)

```ts
// e2e/contact.spec.ts
import { test, expect } from "@playwright/test";

test("visitor can find a service and send a message", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();

  await page.getByRole("link", { name: "Contact" }).click();
  await page.getByLabel("Name").fill("Juan Dela Cruz");
  await page.getByLabel("Email").fill("juan@example.com");
  await page.getByLabel("Message").fill("Testing the contact form end to end.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Message sent")).toBeVisible();
});
```
Run E2E against preview deployments or a locally started production build. Keep the suite small and stable.

## What to test, per skill

| Area | Must-have tests |
|---|---|
| `auth` | login success/failure, generic error message, session regenerated, logout invalidates, reset token single-use and expiring |
| `backend-security` | 401/403/404 matrix per protected route; mass-assignment fields ignored |
| `input-validation` | invalid/missing/oversized fields → 422 with paths |
| `rate-limiting` | limit + 1 request → 429 with `Retry-After` |
| `file-upload-security` | wrong type → 415, too large → 413, renamed executable rejected |
| `hook-building` | `renderHook` for state transitions and cleanup |
| `component-building` | loading, empty, error, success states |
| `accessibility` | axe scan on key pages |

## Anti-patterns

- Snapshot tests of whole pages (break on every change, catch nothing meaningful).
- Testing implementation (`expect(setState).toHaveBeenCalled()`).
- `await sleep(500)` instead of `findBy*` / `waitFor`.
- Shared mutable fixtures leaking state between tests.
- Mocking the module under test, or mocking everything so nothing real runs.

## Checklist

- [ ] Vitest + Testing Library + MSW configured; Supertest + test DB for API; Playwright for critical flows
- [ ] New behaviour covered; bug fixes have regression tests
- [ ] Auth/authorization/validation/rate-limit behaviour tested
- [ ] Tests deterministic (no real network, fake timers where needed)
- [ ] Tests run in CI and block merge on failure

## Related skills
`code-standards`, `ci-cd-deployment`, `component-building`, `hook-building`, `backend-security`
