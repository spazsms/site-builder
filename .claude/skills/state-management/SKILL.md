---
name: state-management
description: Choosing where state lives in a React app - server state, URL state, form state, local UI state and global client state - and the right tool for each (TanStack Query, search params, React Hook Form + Zod, useState/useReducer, Context, Zustand). Use when adding state to a feature, when prop drilling gets painful, when considering a global store, or when building forms.
---

# State Management

Most "state management" problems come from putting state in the wrong place. Classify first, then pick the tool.

## Classify the state

| Kind | Examples | Tool |
|---|---|---|
| **Server state** | Lists, records, user profile from the API | TanStack Query (see `query-handling`) |
| **URL state** | Filters, search term, page, selected tab, sort | Router search params |
| **Form state** | Field values, touched, errors, submit status | React Hook Form + Zod resolver |
| **Local UI state** | Is this dropdown open, hover, input draft | `useState` / `useReducer` in the component |
| **Global client state** | Theme, sidebar collapsed, cart (pre-checkout), auth session *summary* | Context (rarely changes) or Zustand (changes often) |

## Core rules

1. **Never copy server data into a global store.** The query cache *is* the store for server data. Copies go stale.
2. **Derive, don't sync.** If it can be computed from other state or props, compute it during render.
3. **Keep state as close as possible** to where it's used. Lift only when two siblings need it.
4. **Shareable/bookmarkable UI state goes in the URL.** If a user would expect the back button or a shared link to restore it, it's URL state.
5. **Context is for low-frequency values** (theme, locale, current user). Every consumer re-renders when the value changes. Split contexts by concern.
6. **Use Zustand (or similar) for frequently changing global client state**, and always read with selectors.
7. **`useReducer` when state transitions are complex** or several values change together.
8. **One schema for validation** shared by the form and the API (see `input-validation`).

## URL state (React Router example)

```tsx
import { useSearchParams } from "react-router-dom";

export function useServiceFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get("q") ?? "",
    category: params.get("category") ?? "all",
    page: Number(params.get("page") ?? "1"),
  };
  const setFilter = (key: string, value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value); else next.delete(key);
      if (key !== "page") next.delete("page"); // reset paging when filters change
      return next;
    });
  return { filters, setFilter };
}
```
For heavier needs, `nuqs` (Next.js/React Router) gives typed search-param state.

## Form state (React Hook Form + Zod)

```tsx
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ContactSchema, type ContactInput } from "@/shared/schemas/contact"; // same schema the API uses

export function ContactForm() {
  const sendMessage = useSendMessage(); // TanStack mutation
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({ resolver: zodResolver(ContactSchema) });

  const onSubmit = handleSubmit(async (values) => {
    await sendMessage.mutateAsync(values);
    reset();
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="email">Email</label>
      <input
        id="email"
        type="email"
        aria-invalid={!!errors.email}
        aria-describedby={errors.email ? "email-error" : undefined}
        {...register("email")}
      />
      {errors.email && <p id="email-error" role="alert">{errors.email.message}</p>}
      {/* ...more fields */}
      <button type="submit" disabled={isSubmitting}>Send</button>
    </form>
  );
}
```

## Global client state (Zustand) with selectors

```ts
// src/stores/ui-store.ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

type UiState = {
  sidebarOpen: boolean;
  theme: "light" | "dark" | "system";
  toggleSidebar: () => void;
  setTheme: (t: UiState["theme"]) => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      theme: "system",
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setTheme: (theme) => set({ theme }),
    }),
    { name: "ui-prefs" }, // non-sensitive preferences only
  ),
);

// Usage: select only what you need, so the component re-renders only when that changes
const sidebarOpen = useUiStore((s) => s.sidebarOpen);
const toggleSidebar = useUiStore((s) => s.toggleSidebar);
```

## Context done right (low-frequency values)

```tsx
const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const value = useMemo(() => ({ theme, setTheme }), [theme]); // stable unless theme changes
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
```

## useReducer for coupled transitions

```ts
type State = { step: 1 | 2 | 3; data: Partial<Application> };
type Action =
  | { type: "next"; payload: Partial<Application> }
  | { type: "back" }
  | { type: "reset" };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "next": return { step: Math.min(state.step + 1, 3) as State["step"], data: { ...state.data, ...action.payload } };
    case "back": return { ...state, step: Math.max(state.step - 1, 1) as State["step"] };
    case "reset": return { step: 1, data: {} };
  }
}
```

## Anti-patterns

- Redux/Zustand store holding API responses with hand-written `isLoading` flags.
- One giant context with everything, so the whole app re-renders on every keystroke.
- Filters kept in `useState` so refresh/back button loses them.
- Storing tokens, personal data or anything sensitive in persisted client state.
- `useEffect(() => setX(computeFrom(y)), [y])`.

## Checklist

- [ ] Each piece of state classified (server / URL / form / local / global)
- [ ] No server data duplicated into client stores
- [ ] Shareable view state in the URL
- [ ] Forms use RHF + the shared Zod schema
- [ ] Global stores read with selectors; contexts split and memoized
- [ ] Nothing sensitive persisted on the client

## Related skills
`query-handling`, `hook-building`, `input-validation`, `performance-optimization`
