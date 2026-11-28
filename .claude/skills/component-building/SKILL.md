---
name: component-building
description: How to design, build and reuse React components - single responsibility, props API design, composition and slots, variants, compound components, container/presentational split, loading/empty/error states, and when to promote a component to shared. Use when creating or refactoring any React component, building a UI kit on shadcn/ui or MUI, or deciding whether to reuse or duplicate a component.
---

# Component Building

## Core rules

1. **One job per component.** If it fetches data *and* lays out a grid *and* formats dates, split it.
2. **Separate data from display.** A *container* gets data (via hooks) and handles events; a *view* receives props and renders. Views are trivially reusable and testable.
3. **Composition over configuration.** Prefer `children` and slot props to a growing list of boolean props. `<Card><Card.Header/>...</Card>` beats `<Card showHeader headerTitle hasFooter footerAlign="right" />`.
4. **Extend native props.** A `Button` accepts everything a `<button>` does (`ComponentProps<"button">`) and forwards the rest with `...props`.
5. **Variants, not ad-hoc classNames.** Visual options are a typed `variant`/`size` union (with `cva` for Tailwind/shadcn, or MUI's `variant` prop), not free-form style overrides.
6. **Every data-driven component handles four states:** loading, empty, error, success.
7. **Accessible by default.** Semantic element first (`button`, `a`, `label`), keyboard support, visible focus. See `accessibility`.
8. **Never define a component inside another component.** It remounts on every render and loses state.
9. **Stable keys.** Use IDs from data, never array index for lists that can reorder, insert or delete.
10. **Promote to shared on the second real use** (`features/x/components` → `components/`). Shared components contain no feature/business logic.
11. **Wrap third-party UI once.** Feature code imports `@/components/ui/Button`, never MUI/shadcn directly in 50 places, so swapping or restyling is a one-file change.

## Props API design

- Few required props; sensible defaults for the rest.
- Name callbacks `onX` (`onSelect`, `onOpenChange`); pass values, not events, when possible: `onChange(value)`.
- Support both **controlled** (`value` + `onChange`) and **uncontrolled** (`defaultValue`) for inputs and toggles when reused widely.
- Avoid passing whole objects when a component needs two fields; it couples the component to the data shape. Exception: domain components like `ServiceCard service={service}` are fine.
- Booleans read positively: `disabled`, `isLoading`, not `notEnabled`.

## Pattern: primitive with variants (shadcn/Tailwind style)

```tsx
// src/components/ui/Button.tsx
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        danger: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      },
      size: { sm: "h-8 px-3 text-sm", md: "h-10 px-4", lg: "h-12 px-6 text-lg" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { isLoading?: boolean };

export function Button({ className, variant, size, isLoading, disabled, children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading && <Spinner aria-hidden />}
      {children}
    </button>
  );
}
```
In React 19, `ref` is a normal prop for function components, so `ComponentProps<"button">` already carries it; on React 18 wrap with `forwardRef`.

With MUI, the same idea: a thin wrapper that fixes the allowed variants and theme tokens, re-exported from `components/ui`.

## Pattern: compound component (shared state via context)

```tsx
// src/components/ui/Disclosure.tsx
import { createContext, useContext, useId, useState, type ReactNode } from "react";

type Ctx = { open: boolean; toggle: () => void; panelId: string };
const DisclosureContext = createContext<Ctx | null>(null);

function useDisclosureContext() {
  const ctx = useContext(DisclosureContext);
  if (!ctx) throw new Error("Disclosure.* must be used inside <Disclosure>");
  return ctx;
}

export function Disclosure({ children, defaultOpen = false }: { children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <DisclosureContext.Provider value={{ open, toggle: () => setOpen((o) => !o), panelId }}>
      {children}
    </DisclosureContext.Provider>
  );
}

Disclosure.Trigger = function Trigger({ children }: { children: ReactNode }) {
  const { open, toggle, panelId } = useDisclosureContext();
  return (
    <button type="button" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
      {children}
    </button>
  );
};

Disclosure.Panel = function Panel({ children }: { children: ReactNode }) {
  const { open, panelId } = useDisclosureContext();
  return <div id={panelId} hidden={!open}>{children}</div>;
};
```

## Pattern: container + view with all four states

```tsx
// features/services/components/ServiceListContainer.tsx
export function ServiceListContainer({ filters }: { filters: ServiceFilters }) {
  const { data, isPending, isError, error, refetch } = useServices(filters); // see query-handling
  if (isPending) return <ServiceListSkeleton />;
  if (isError) return <ErrorState message={toUserMessage(error)} onRetry={refetch} />;
  if (data.length === 0) return <EmptyState title="No services yet" />;
  return <ServiceList services={data} />;
}

// features/services/components/ServiceList.tsx  (pure view: easy to test, reuse and preview)
export function ServiceList({ services }: { services: Service[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {services.map((s) => (
        <li key={s.id}><ServiceCard service={s} /></li>
      ))}
    </ul>
  );
}
```

## Pattern: polymorphic link/button without duplication

Use the UI kit's `asChild` (Radix/shadcn `Slot`) or MUI's `component` prop instead of building a second "LinkButton":
```tsx
<Button asChild><a href="/contact">Contact us</a></Button>      {/* shadcn */}
<Button component={RouterLink} to="/contact">Contact us</Button>  {/* MUI */}
```

## Reuse decision guide

| Situation | Do |
|---|---|
| Used in one feature only | Keep in `features/<x>/components` |
| Used in 2+ features, no business logic | Move to `components/` (or `components/ui` if primitive) |
| Similar but with feature-specific logic | Share the view; keep logic in each feature's container/hook |
| Needs 3+ boolean props to cover cases | Split into composable parts or separate components |

## Anti-patterns

- God components (500+ lines). Split by section/responsibility.
- Prop drilling more than ~2 levels. Use composition (pass the element), context, or a store (see `state-management`).
- `useEffect` to sync props into state. Derive during render instead.
- Inline style objects and anonymous objects as props on hot paths without need (only matters when measured; see `performance-optimization`).
- Using `div` with `onClick` instead of `button`.

## Checklist

- [ ] Single responsibility; view separated from data fetching
- [ ] Props typed, extend native element props where relevant, `...rest` forwarded
- [ ] Variants are typed unions; no one-off style hacks
- [ ] Loading, empty, error and success states handled
- [ ] Keyboard + screen reader basics work
- [ ] Lives in the right folder (feature vs shared)
- [ ] Has a test for behaviour (see `testing`)

## Related skills
`hook-building`, `state-management`, `accessibility`, `performance-optimization`, `testing`
