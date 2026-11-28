---
name: frontend-security
description: Browser-side security for React apps - XSS prevention, safe HTML and URL handling, Content Security Policy and security headers, token storage, CSRF, open redirects, third-party scripts, postMessage, and keeping secrets out of the bundle. Use when rendering user content, handling auth tokens in the browser, adding a third-party script, configuring deployment headers, or reviewing UI code for security.
---

# Frontend Security

**Mindset:** the browser is enemy territory. Anything in the client (code, env vars, validation, route guards) can be read and bypassed. Frontend security protects *users* from attacks like XSS; the *server* enforces every rule (see `backend-security`).

## Core rules

1. **Let React escape output.** `{value}` in JSX is safe. Treat `dangerouslySetInnerHTML` as a code smell; if unavoidable, sanitize with DOMPurify first.
2. **Validate URLs before using them** in `href`, `src`, `window.location` or `window.open`. `javascript:` and `data:` URLs execute code.
3. **Never use `eval`, `new Function`, or string `setTimeout`.**
4. **Auth tokens live in `httpOnly; Secure; SameSite` cookies**, not localStorage/sessionStorage (any XSS can read storage).
5. **Protect cookie-authenticated state changes from CSRF:** `SameSite=Lax` or `Strict` plus a CSRF token (or custom header check) for non-GET requests.
6. **No secrets in the bundle.** `VITE_*` / `NEXT_PUBLIC_*` are public (see `config-and-secrets`).
7. **Ship security headers including a CSP** from the server/CDN.
8. **Prevent open redirects:** only redirect to same-origin relative paths from query params like `?next=`.
9. **Client-side validation and route guards are UX, not security.**
10. **Minimise third-party scripts.** Each one runs with full access to your page. Pin versions, use SRI for CDN scripts, and load analytics/chat widgets only where needed.
11. **Check `event.origin` on every `postMessage` listener**, and pass an explicit target origin when sending.
12. **Don't leak data:** no tokens/PII in URLs, `console.log`, error reporting payloads or public source maps.

## Safe HTML (when you truly need it)

```tsx
import DOMPurify from "dompurify";

export function RichText({ html }: { html: string }) {
  const clean = DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  return <div className="prose" dangerouslySetInnerHTML={{ __html: clean }} />;
}
```
For Markdown, use a renderer that doesn't allow raw HTML by default (e.g. `react-markdown` without `rehype-raw`).

## Safe URLs

```ts
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

export function safeUrl(input: string | null | undefined, fallback = "#"): string {
  if (!input) return fallback;
  try {
    const url = new URL(input, window.location.origin);
    return ALLOWED_PROTOCOLS.has(url.protocol) ? url.toString() : fallback;
  } catch {
    return fallback;
  }
}

// <a href={safeUrl(user.website)} target="_blank" rel="noopener noreferrer">Website</a>
```

## Safe redirects

```ts
export function safeRedirectPath(next: string | null, fallback = "/"): string {
  if (!next) return fallback;
  // must be a relative path on this site: "/x", not "//evil.com" or "/\evil.com"
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
```

## Security headers (Vercel example: `vercel.json`)

```json
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://api.example.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests"
        },
        { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
        { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" }
      ]
    }
  ]
}
```
Notes:
- `style-src 'unsafe-inline'` is usually needed for CSS-in-JS (MUI/Emotion). Avoid `'unsafe-inline'` in `script-src`; use nonces/hashes if inline scripts are unavoidable.
- Roll out a new CSP with `Content-Security-Policy-Report-Only` first, fix violations, then enforce.
- `frame-ancestors 'none'` blocks clickjacking (replaces `X-Frame-Options`).
- Express backends: use `helmet()` (see `backend-security`).

## Token handling patterns

```ts
// API client: rely on the browser sending the httpOnly cookie
fetch(url, { credentials: "include", headers: { "X-CSRF-Token": csrfToken } });
```
- If you must use bearer tokens in a SPA (third-party API), keep the access token **in memory only**, short-lived, refreshed via an httpOnly refresh cookie.
- On logout: call the server to invalidate the session, clear the query cache (`queryClient.clear()`), and redirect.

## postMessage

```ts
window.addEventListener("message", (event) => {
  if (event.origin !== "https://trusted.example.com") return;
  // validate event.data shape with zod before using it
});
otherWindow.postMessage(payload, "https://trusted.example.com"); // never "*"
```

## Third-party and supply chain

- `<script src="https://cdn..." integrity="sha384-..." crossorigin="anonymous">` for CDN assets.
- `npm audit`, Dependabot, and reviewing new dependencies (see `code-standards`).
- Self-host fonts/scripts where practical; it also helps CSP and performance.

## Build and deploy

- Don't publish source maps publicly in production (Vite: `build.sourcemap: "hidden"` and upload to your error tracker).
- Remove debug panels/feature flags that expose internals in production builds.
- Serve only over HTTPS.

## Checklist

- [ ] No unsanitized `dangerouslySetInnerHTML`; no `eval`
- [ ] User-supplied URLs validated; external links use `rel="noopener noreferrer"`
- [ ] Tokens in httpOnly Secure SameSite cookies; CSRF protection on mutations
- [ ] No secrets in client env vars or code
- [ ] CSP + HSTS + nosniff + Referrer-Policy + Permissions-Policy + frame-ancestors set
- [ ] Redirect targets validated
- [ ] Third-party scripts minimal, pinned, SRI where from CDN
- [ ] No PII/tokens in URLs, logs or public source maps

## Related skills
`backend-security`, `auth`, `config-and-secrets`, `input-validation`
