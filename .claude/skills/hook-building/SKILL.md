---
name: hook-building
description: How to design, build and reuse custom React hooks - when to extract a hook, naming and return shapes, effect cleanup, honest dependency arrays, avoiding unnecessary effects, SSR safety, useSyncExternalStore, and testing hooks. Use when writing or refactoring a custom hook, extracting repeated stateful logic from components, or debugging effects and stale closures.
---

# Hook Building

A custom hook is a function that reuses **stateful logic** (not UI). Components describe *what* to show; hooks hide *how* state and side effects work.

## When to extract a hook

- The same `useState` + `useEffect` combination appears in two components.
- A component's logic is hard to read because of effect plumbing.
- You want to give domain meaning to low-level calls: `useServices()` instead of `useQuery({...})` in every component.

Do **not** make a hook for pure computation with no React state; that's a plain function.

## Core rules

1. **Name it `useSomething`** and follow the Rules of Hooks: top level only, never inside conditions/loops.
2. **Return shape:** 1 value → return it; 2 values → tuple `[value, setValue]`; 3+ → object `{ data, isOpen, open, close }` so callers can pick by name.
3. **Every effect that subscribes cleans up** (listeners, timers, sockets, observers, `AbortController`).
4. **Dependency arrays are honest.** Never silence `react-hooks/exhaustive-deps`; restructure instead (move function inside the effect, use a ref for "latest value", or `useEffectEvent` on React 19.2+).
5. **You might not need an effect.** Derived values are computed during render. Event-driven work goes in event handlers. Effects are for syncing with *external* systems.
6. **Don't fetch with `useEffect` + `useState` in feature code.** Use TanStack Query wrapped in a domain hook (see `query-handling`). It handles caching, races, retries and cancellation.
7. **SSR-safe.** Never touch `window`/`document`/`localStorage` during render; do it in effects or via `useSyncExternalStore` with a server snapshot.
8. **Memoize only what callers need to be stable** (returned callbacks used in their dependency arrays). If the project uses the React Compiler, skip manual `useMemo`/`useCallback` unless profiling shows a need.
9. **Hooks don't return JSX.** If it renders, it's a component.
10. **Generic hooks go in `src/hooks/`; domain hooks live in their feature** (`features/services/hooks/`).

## Reusable generic hooks

### useDebouncedValue

```ts
import { useEffect, useState } from "react";

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
```

### useMediaQuery: subscribing to an external store the right way

```ts
import { useCallback, useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false, // server snapshot
  );
}
```

### useEventListener: latest handler without re-subscribing

```ts
import { useEffect, useLayoutEffect, useRef } from "react";

export function useEventListener<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
  enabled = true,
) {
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler; // always call the latest closure
  });

  useEffect(() => {
    if (!enabled) return;
    const listener = (e: WindowEventMap[K]) => handlerRef.current(e);
    window.addEventListener(type, listener);
    return () => window.removeEventListener(type, listener);
  }, [type, enabled]);
}
```
On React 19.2+, `useEffectEvent` replaces the ref pattern.

### useDisclosure: tiny state machine with stable callbacks

```ts
import { useCallback, useState } from "react";

export function useDisclosure(initial = false) {
  const [isOpen, setIsOpen] = useState(initial);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);
  return { isOpen, open, close, toggle };
}
```

### useLocalStorage: SSR-safe, tolerant of bad data

```ts
import { useCallback, useEffect, useState } from "react";

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* corrupted or blocked storage: keep initial value */
    }
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* quota exceeded or private mode */
      }
    },
    [key],
  );

  return [value, update] as const;
}
```
Never store auth tokens or personal data in localStorage (see `frontend-security`).

## Domain hooks: compose, don't repeat

```ts
// features/services/hooks/useServiceSearch.ts
export function useServiceSearch() {
  const [term, setTerm] = useState("");
  const debounced = useDebouncedValue(term.trim(), 300);
  const query = useServices({ q: debounced || undefined }); // TanStack Query hook
  return { term, setTerm, ...query };
}
```
The component now reads like a sentence: `const { term, setTerm, data, isPending } = useServiceSearch();`

## "You might not need an effect" quick fixes

```tsx
// Bad: derived state synced with an effect (extra render, can go stale)
const [fullName, setFullName] = useState("");
useEffect(() => setFullName(`${first} ${last}`), [first, last]);

// Good: compute during render
const fullName = `${first} ${last}`;

// Bad: resetting state when a prop changes
useEffect(() => setComment(""), [postId]);

// Good: give the component a key so React resets it
<CommentBox key={postId} />
```

## Testing hooks

```ts
import { renderHook, act } from "@testing-library/react";
import { vi } from "vitest";

test("useDebouncedValue waits before updating", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), {
    initialProps: { v: "a" },
  });
  rerender({ v: "ab" });
  expect(result.current).toBe("a");
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("ab");
  vi.useRealTimers();
});
```

## Anti-patterns

- "God hooks" returning 20 values for a whole page. Split by concern.
- Effects with missing deps "because it works", which leads to stale closure bugs.
- Effects that set state from other state (chains of effects). Derive or use a reducer.
- Calling hooks conditionally (`if (user) useThing()`). Pass `enabled` instead.
- Hooks with hidden global side effects (mutating module-level variables).

## Checklist

- [ ] Named `useX`, lives in `src/hooks` (generic) or the feature (domain)
- [ ] Return shape follows the 1/2/3+ rule
- [ ] Every subscription/timer/request is cleaned up or aborted
- [ ] No disabled exhaustive-deps warnings
- [ ] No effect for derived state; no `useEffect` data fetching
- [ ] SSR-safe access to browser APIs
- [ ] Unit test with `renderHook`

## Related skills
`component-building`, `query-handling`, `state-management`, `testing`
