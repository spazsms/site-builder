---
name: hashing
description: Choosing and using the right cryptographic primitive - password hashing (Argon2id, bcrypt) with rehash-on-login, hashing high-entropy tokens and API keys (SHA-256), HMAC signatures, checksums, timing-safe comparison, random token generation, and when to use encryption (AES-256-GCM) instead. Use when storing passwords, tokens or API keys, signing or verifying data, deduplicating files, or encrypting sensitive fields.
---

# Hashing (and When Not to Hash)

## Pick the right tool

| Need | Use | Never |
|---|---|---|
| Store user passwords | **Argon2id** (or bcrypt) | MD5, SHA-1, SHA-256 alone, encryption |
| Store reset tokens, session IDs, API keys (high-entropy random) | **SHA-256** of the token | Plaintext |
| Prove a message came from you / wasn't altered (webhooks, signed URLs, cookies) | **HMAC-SHA256** with a secret | Plain hash (anyone can recompute it) |
| File integrity, dedupe, ETags | **SHA-256** checksum | MD5 for anything security-related |
| Data you must read back later (national ID, bank details, OAuth refresh tokens) | **Encryption**: AES-256-GCM with a managed key | Hashing (it's one-way) |
| Random tokens/IDs | `crypto.randomBytes` / `crypto.randomUUID` | `Math.random()` |

- **Hashing** = one-way. **Encryption** = two-way with a key. **Encoding** (base64) = no security at all.
- **Never roll your own crypto.** Use Node's `crypto` and well-known libraries.

## Core rules

1. **Passwords: Argon2id** with at least OWASP's minimum (memory 19 MiB, iterations 2, parallelism 1); the `argon2` package defaults are stronger. bcrypt is acceptable at cost ≥ 10 (12 is common), but it truncates input at 72 bytes.
2. **Salts are automatic** with Argon2/bcrypt (stored inside the hash string). Don't add your own salt column.
3. **Optional pepper:** an app-wide secret kept outside the DB (env/secret store), applied as HMAC before hashing. Helps if only the DB leaks.
4. **Rehash on login** when parameters get stronger (`needsRehash`).
5. **Hash high-entropy tokens with fast SHA-256.** Slow hashing is only needed for low-entropy human secrets (passwords, PINs).
6. **Compare secrets in constant time** (`crypto.timingSafeEqual`), or by looking up the hash in the DB.
7. **Hash on the server.** Client-side hashing doesn't replace TLS (the hash just becomes the password).
8. **Generate tokens with ≥ 128 bits of randomness** (32 bytes is a good default).
9. **Encryption keys live in a KMS/secret store**, are rotated, and are never committed.

## Password hashing (argon2)

```ts
// lib/password.ts
import argon2 from "argon2";

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456, // KiB = 19 MiB (OWASP minimum; raise if your servers allow)
  timeCost: 2,
  parallelism: 1,
} as const;

export const hashPassword = (password: string) => argon2.hash(password, ARGON2_OPTIONS);

export async function verifyPassword(hash: string, password: string) {
  const ok = await argon2.verify(hash, password);
  return { ok, needsRehash: ok && argon2.needsRehash(hash, ARGON2_OPTIONS) };
}

// On successful login:
// const { ok, needsRehash } = await verifyPassword(user.passwordHash, password);
// if (ok && needsRehash) await usersRepo.updatePasswordHash(user.id, await hashPassword(password));
```

### bcrypt alternative

```ts
import bcrypt from "bcrypt";
const COST = 12;
export const hashPassword = (pw: string) => bcrypt.hash(pw, COST);
export const verifyPassword = (hash: string, pw: string) => bcrypt.compare(pw, hash);
// Reject passwords longer than 72 bytes, or pre-hash with HMAC-SHA256 + pepper.
```

### Pepper (optional)

```ts
import { createHmac } from "node:crypto";
const peppered = (pw: string) => createHmac("sha256", env.PASSWORD_PEPPER).update(pw).digest("base64");
// hash: argon2.hash(peppered(pw), opts) · verify: argon2.verify(hash, peppered(pw))
```
Rotating a pepper requires re-hashing at next login; plan for a pepper version prefix.

## Tokens and API keys

```ts
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

export const sha256Hex = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

// One-time tokens (reset, verify, invite)
export function generateToken() {
  const token = randomBytes(32).toString("base64url"); // give to the user
  return { token, tokenHash: sha256Hex(token) };      // store only tokenHash
}

// API keys: recognizable prefix + id for lookup + secret
export function generateApiKey() {
  const id = randomBytes(6).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  return { display: `sk_live_${id}_${secret}`, id, secretHash: sha256Hex(secret) };
}

export function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
```
Show the API key to the user once; they must copy it then.

## HMAC signatures

```ts
import { createHmac } from "node:crypto";

export const sign = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(payload).digest("hex");

// Signed, expiring link: /download?file=abc&exp=1767225600&sig=...
export function signUrlParams(fileId: string, expiresAtSec: number) {
  return { file: fileId, exp: String(expiresAtSec), sig: sign(`${fileId}.${expiresAtSec}`, env.URL_SIGNING_SECRET) };
}
export function verifyUrlParams(p: { file: string; exp: string; sig: string }) {
  if (Number(p.exp) < Date.now() / 1000) return false;
  return safeEqualHex(sign(`${p.file}.${p.exp}`, env.URL_SIGNING_SECRET), p.sig);
}
```
Webhook verification example: see `backend-security`.

## File checksums

```ts
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";

export async function fileSha256(path: string) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}
```

## Field encryption (AES-256-GCM): when you need the value back

```ts
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const KEY = Buffer.from(env.DATA_ENCRYPTION_KEY, "base64"); // 32 bytes, from KMS/secret store
const VERSION = "v1";                                       // allows key rotation later

export function encrypt(plaintext: string): string {
  const iv = randomBytes(12);                               // unique per encryption, never reuse
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ciphertext].map((p) => (typeof p === "string" ? p : p.toString("base64"))).join(".");
}

export function decrypt(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(".");
  if (version !== VERSION || !ivB64 || !tagB64 || !dataB64) throw new Error("Unsupported ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", KEY, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
}
```
If you need to search on an encrypted field (e.g. find by national ID), store an additional **HMAC** of the normalized value as a "blind index".

## Anti-patterns

- `md5(password)` or `sha256(password + salt)`: GPU-crackable in hours.
- Encrypting passwords (if the key leaks, every password leaks).
- Storing reset tokens or API keys in plaintext.
- `===` comparison of signatures/tokens (timing leak).
- `Math.random()` for anything security related.
- Reusing an IV/nonce with the same GCM key.

## Checklist

- [ ] Passwords: Argon2id (or bcrypt ≥ 10) + rehash on login
- [ ] Tokens/API keys stored as SHA-256 hashes; generated with `crypto.randomBytes`
- [ ] HMAC for signatures; constant-time comparison
- [ ] Reversible secrets encrypted with AES-256-GCM, key in KMS/secret store, versioned
- [ ] No MD5/SHA-1 for security; no `Math.random()` for tokens

## Related skills
`auth`, `backend-security`, `config-and-secrets`, `file-upload-security`
