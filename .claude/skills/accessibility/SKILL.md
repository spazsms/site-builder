---
name: accessibility
description: Accessibility (a11y) standards for web UIs targeting WCAG 2.2 AA - semantic HTML, keyboard support, focus management, labels and form errors, color contrast, alt text, ARIA usage, live regions, reduced motion, and automated a11y testing. Use when building or reviewing any UI component, form, modal, menu or page, especially for public or government-facing sites.
---

# Accessibility

Accessible sites work for keyboard users, screen reader users, people with low vision or motor impairments, and everyone on a bad phone in bright sunlight. Public-sector sites are often legally required to meet **WCAG 2.1/2.2 AA**.

## Core rules

1. **Semantic HTML first.** `<button>` for actions, `<a href>` for navigation, `<nav>`, `<main>`, `<header>`, `<footer>`, `<ul>` for lists, `<table>` for tabular data. Native elements give keyboard and screen reader support for free.
2. **No ARIA is better than bad ARIA.** Add ARIA only when no native element does the job, and then follow the WAI-ARIA Authoring Practices pattern exactly.
3. **Everything works with a keyboard:** Tab/Shift+Tab to reach, Enter/Space to activate, Escape to close overlays, arrow keys inside composite widgets (menus, tabs).
4. **Visible focus indicator** on every interactive element. Never `outline: none` without a replacement (`focus-visible` ring).
5. **Every input has a programmatic label** (`<label htmlFor>`). Placeholders are not labels.
6. **Errors are announced and linked:** `aria-invalid`, `aria-describedby` pointing to the message, focus the first invalid field on submit.
7. **Color contrast:** text ≥ 4.5:1 (large text ≥ 3:1), UI components and focus rings ≥ 3:1. Never convey meaning by color alone.
8. **Images:** meaningful images get descriptive `alt`; decorative images get `alt=""`. Icon-only buttons get `aria-label`.
9. **One `<h1>` per page and headings in order** (h1 → h2 → h3), no skipping levels for styling.
10. **Manage focus for overlays:** move focus into a dialog on open, trap it inside, return it to the trigger on close. Use the UI kit's Dialog (Radix/shadcn, MUI) rather than building your own.
11. **Announce async changes** (toast, "3 results found", form saved) with a polite live region.
12. **Respect `prefers-reduced-motion`.**
13. **Touch targets at least 24×24 CSS px** (44×44 recommended).
14. **Set the page language** (`<html lang="en">`) and a unique, descriptive `<title>` per page/route.

## Patterns

### Skip link

```tsx
<a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:p-2">
  Skip to main content
</a>
{/* ... header/nav ... */}
<main id="main" tabIndex={-1}>...</main>
```

### Accessible form field

```tsx
type FieldProps = { id: string; label: string; error?: string; hint?: string } & ComponentProps<"input">;

export function TextField({ id, label, error, hint, ...props }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div>
      <label htmlFor={id}>{label}{props.required && <span aria-hidden> *</span>}</label>
      {hint && <p id={hintId} className="text-sm text-muted-foreground">{hint}</p>}
      <input
        id={id}
        aria-invalid={!!error || undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {error && <p id={errorId} className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
```

### Icon-only button

```tsx
<button type="button" aria-label="Close menu" onClick={close}>
  <XIcon aria-hidden="true" />
</button>
```

### Live region for async status

```tsx
<div aria-live="polite" role="status" className="sr-only">
  {isFetching ? "Loading services" : `${count} services found`}
</div>
```

### Mobile menu toggle

```tsx
<button type="button" aria-expanded={isOpen} aria-controls="mobile-nav" onClick={toggle}>
  Menu
</button>
<nav id="mobile-nav" hidden={!isOpen} aria-label="Main">...</nav>
```

### Reduced motion

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

## Testing

- **Lint:** `eslint-plugin-jsx-a11y` in the ESLint config.
- **Unit/integration:** query by role and label in Testing Library (`getByRole("button", { name: /send/i })`). If you can't find it by role, a screen reader can't either.
- **Automated scan:** `@axe-core/playwright` in E2E tests, or `vitest-axe`/`jest-axe` for components; Lighthouse accessibility score in CI.
- **Manual (each release):** unplug the mouse and complete the main flows with the keyboard; zoom to 200%; run a screen reader (NVDA on Windows, VoiceOver on macOS/iOS, TalkBack on Android) over key pages.

```ts
// e2e/a11y.spec.ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("home page has no detectable a11y violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});
```

## Anti-patterns

- `<div onClick>` as a button (no keyboard, no role).
- Removing focus outlines globally.
- `aria-label` on non-interactive `div`s, or `role="button"` on a `<button>`.
- Auto-playing carousels/video without pause controls.
- Disabled submit buttons with no explanation of what's missing.
- Text baked into images.

## Checklist

- [ ] Landmarks (`header`, `nav`, `main`, `footer`), one `h1`, ordered headings, page `lang` and `title`
- [ ] All functionality reachable and usable by keyboard, focus visible, logical tab order
- [ ] Inputs labelled; errors linked with `aria-describedby` and announced
- [ ] Contrast meets AA; meaning not by color alone
- [ ] Images have correct `alt`; icon buttons have `aria-label`
- [ ] Dialogs/menus manage focus (use the UI kit's accessible primitives)
- [ ] Async updates announced via live region; reduced motion respected
- [ ] jsx-a11y lint clean; axe scan has no violations

## Related skills
`component-building`, `testing`, `performance-optimization`
