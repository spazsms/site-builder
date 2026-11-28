---
name: input-validation
description: Schema-first input validation with Zod shared between frontend and backend - validating body/query/params/headers, env, webhooks and external API responses; allowlisting fields, length limits, coercion, normalization, and returning 422 field errors. Use when adding a form, an API endpoint, a query parameter, or consuming any data you don't control.
---

# Input Validation

**Rule zero:** validate at every trust boundary, on the server, with a schema. Client-side validation is for UX only.

Trust boundaries: HTTP request (body, query, params, headers, cookies), file uploads, webhooks, message queues, environment variables, third-party API responses, data read back from browser storage.

## Core rules

1. **Schema-first.** Define the shape once with Zod; derive TypeScript types from it (`z.infer`). Never maintain a separate interface that can drift.
2. **Share schemas** between the form and the API (`shared/schemas/*`).
3. **Allowlist, don't blocklist.** Accept only known fields and known values (enums). Zod objects strip unknown keys by default; use `.strict()` where an unknown key should be an error.
4. **Bound everything:** max length on every string, min/max on numbers, max items on arrays, max size on uploads.
5. **Coerce query/params explicitly** (they're always strings): `z.coerce.number()`.
6. **Normalize before use:** trim strings, lowercase emails, standardize phone formats.
7. **Validate, then authorize, then act.** Validation answers "is this well-formed?", not "is this allowed?".
8. **Return 422 with field-level errors** in the standard error shape (see `api-design`). Don't echo raw input back in error messages.
9. **Validation is not output encoding.** Valid input can still be dangerous in another context (HTML, SQL, shell). Escape/parameterize at the output.
10. **Validate external data you consume**, not just data you receive.

## Shared schema

```ts
// shared/schemas/contact.ts
import { z } from "zod";

export const ContactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{7,20}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
  subject: z.enum(["general", "permits", "complaints", "other"]),
  message: z.string().trim().min(10, "Message is too short").max(2000),
});

export type ContactInput = z.infer<typeof ContactSchema>;
```

## Query and params schemas

```ts
export const IdParams = z.object({ id: z.string().uuid() });

export const ListServicesQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(["permits", "health", "social", "all"]).default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
  sort: z.enum(["name", "-name", "createdAt", "-createdAt"]).default("-createdAt"),
});
```

## Express validation middleware

```ts
// middleware/validate.ts
import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";

type Source = "body" | "query" | "params";

export const validate =
  (schema: ZodType, source: Source = "body") =>
  (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(
        new ValidationError(
          result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        ),
      );
    }
    res.locals[source] = result.data; // use the parsed, typed, normalized value downstream
    next();
  };
```
Handlers read `res.locals.body` / `res.locals.query` (the cleaned data), never the raw `req.body`. (In Express 5 `req.query` is read-only, so storing parsed data in `res.locals` works on both versions.)

`ValidationError` (see `error-handling-logging`) becomes a 422 problem+json response:
```json
{ "status": 422, "code": "VALIDATION_ERROR", "title": "Validation failed",
  "errors": [{ "path": "email", "message": "Enter a valid email" }] }
```

## Frontend: same schema, instant feedback

```ts
useForm<ContactInput>({ resolver: zodResolver(ContactSchema), mode: "onBlur" });
```
Map server 422 errors back onto fields so server-only rules (e.g. "email already registered") display inline:
```ts
onError: (err) => {
  if (err instanceof ApiError && err.status === 422) {
    for (const e of (err.details as { errors: { path: string; message: string }[] }).errors) {
      setError(e.path as keyof ContactInput, { message: e.message });
    }
  }
}
```

## Useful patterns

```ts
// Strict object: reject unexpected keys (good for admin/config endpoints)
const UpdateSettings = z.object({ siteName: z.string().max(80) }).strict();

// Partial update from the create schema
const UpdateServiceBody = CreateServiceBody.partial().refine(
  (v) => Object.keys(v).length > 0, "Provide at least one field",
);

// Cross-field rule
const DateRange = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((v) => v.to >= v.from, { message: "End date must be after start date", path: ["to"] });

// Safe IDs / slugs
const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);

// Validate data read from localStorage or a third-party API
const Prefs = z.object({ theme: z.enum(["light", "dark"]) }).catch({ theme: "light" });
```

## Anti-patterns

- `if (!req.body.email) ...` hand-written checks scattered through controllers.
- Passing `req.body` straight into an ORM `create`/`update` (mass assignment).
- Strings with no max length (memory abuse, DB errors, ReDoS on later regexes).
- Different rules in the form and the API.
- Trusting `Content-Type`, file extensions or client-computed totals/prices.

## Checklist

- [ ] Every endpoint validates body, query and params with a Zod schema
- [ ] Handlers use the parsed data, not raw `req.*`
- [ ] Every string/array/number bounded; enums for fixed sets; unknown keys stripped or rejected
- [ ] Schemas shared with frontend forms; types inferred from schemas
- [ ] 422 responses with field errors; frontend maps them to fields
- [ ] Env, webhooks and third-party responses validated too

## Related skills
`api-design`, `backend-security`, `state-management`, `file-upload-security`, `config-and-secrets`
