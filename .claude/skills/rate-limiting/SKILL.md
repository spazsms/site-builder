---
name: rate-limiting
description: Rate limiting and abuse protection for APIs - where to apply limits, choosing keys (IP, user, account, API key), algorithms (fixed window, sliding window, token bucket), distributed stores (Redis/Upstash), 429 responses with Retry-After and RateLimit headers, brute-force protection for login/OTP, and client-side backoff. Use when exposing any public endpoint, building auth, uploads, search or other expensive endpoints, or deploying behind a proxy/serverless.
---

# Rate Limiting

Rate limits protect against brute force, credential stuffing, scraping, spam, accidental client loops and runaway costs.

## Core rules

1. **Layered limits:** a generous global limit per IP for all `/api` routes, plus strict per-route limits on sensitive or expensive endpoints.
2. **Pick the right key:**
   - Anonymous traffic → IP address.
   - Authenticated traffic → user ID (fairer than IP behind shared NAT, e.g. an office network).
   - Login/OTP/reset → **both** IP and target account (email/phone).
   - Machine clients → API key.
3. **Use a shared store (Redis) when you run more than one instance** or serverless functions. In-memory limits only work on a single process.
4. **Get the client IP right.** Behind a proxy/load balancer set `trust proxy` to the exact number of hops; otherwise everyone shares one IP, or attackers spoof `X-Forwarded-For`.
5. **Respond with `429 Too Many Requests`**, a `Retry-After` header and standard `RateLimit` headers, in the normal problem+json error shape.
6. **Don't hard-lock accounts** on failed logins (that lets attackers lock out real users). Use per-account throttling with temporary blocks and progressive delays, plus per-IP limits; alert on spikes.
7. **Decide fail-open vs fail-closed** if Redis is down: usually fail-open for general traffic (log loudly) and fail-closed for login/OTP.
8. **Don't limit health checks**, and exempt trusted internal callers explicitly, never by default.
9. **Add an edge layer** (Vercel Firewall, Cloudflare, AWS WAF) for volumetric attacks; app-level limits handle business logic.
10. **Clients back off:** respect `Retry-After`, exponential backoff with jitter, no auto-retry loops on 429.

## Suggested starting limits

| Endpoint | Key | Limit |
|---|---|---|
| All `/api` | IP | 300 / 15 min |
| Login | IP | 20 / 15 min |
| Login | account (email) | 5 / 15 min, then block 15 min |
| Signup | IP | 5 / hour |
| Password reset / OTP send | account + IP | 3 / hour per account |
| OTP verify | account | 5 attempts per code |
| Upload | user | 20 / hour |
| Search / export / AI calls | user | 30 / min |
| Contact form | IP | 5 / hour (+ CAPTCHA or honeypot) |

Tune with real traffic data; log every 429 to see who hits limits.

## Algorithms in one line each

- **Fixed window:** count per clock window. Simple, allows bursts at window edges.
- **Sliding window:** smooths the edge burst. A good default.
- **Token bucket:** steady refill rate + burst capacity. Good for APIs with bursty legitimate use.

## Global limiter (express-rate-limit + Redis)

```ts
import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../lib/redis"; // node-redis client

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",   // RateLimit + RateLimit-Policy headers
  legacyHeaders: false,
  store: new RedisStore({ sendCommand: (...args: string[]) => redis.sendCommand(args) }),
  handler: (req, res) => {
    res.status(429).type("application/problem+json").json({
      type: "https://api.example.com/errors/rate-limited",
      title: "Too many requests",
      status: 429,
      code: "RATE_LIMITED",
      requestId: req.id,
    });
  },
});

// app.use("/api", globalRateLimiter);
```
For per-user keys, set `keyGenerator` to the user ID when authenticated and fall back to the library's IPv6-safe IP key helper.

## Login brute-force protection (rate-limiter-flexible + ioredis)

```ts
import { RateLimiterRedis, RateLimiterRes } from "rate-limiter-flexible";

const byIp = new RateLimiterRedis({
  storeClient: redis, keyPrefix: "rl:login:ip", points: 20, duration: 15 * 60,
});
const byAccount = new RateLimiterRedis({
  storeClient: redis, keyPrefix: "rl:login:acct", points: 5, duration: 15 * 60, blockDuration: 15 * 60,
});

export const loginLimiter = {
  async consume(req: Request, email: string) {
    const account = email.trim().toLowerCase();
    try {
      await Promise.all([byIp.consume(req.ip ?? "unknown"), byAccount.consume(account)]);
    } catch (err) {
      if (err instanceof RateLimiterRes) {
        throw new TooManyRequestsError(Math.ceil(err.msBeforeNext / 1000)); // → 429 + Retry-After
      }
      throw err; // store failure: fail closed for login
    }
  },
  async reset(email: string) {
    await byAccount.delete(email.trim().toLowerCase()); // successful login clears the account counter
  },
};
```

## Serverless / Vercel (Upstash)

```ts
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(10, "10 s"),
  prefix: "rl:api",
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous";
  const { success, reset } = await ratelimit.limit(ip);
  if (!success) {
    return new Response(JSON.stringify({ status: 429, code: "RATE_LIMITED" }), {
      status: 429,
      headers: {
        "Content-Type": "application/problem+json",
        "Retry-After": String(Math.max(1, Math.ceil((reset - Date.now()) / 1000))),
      },
    });
  }
  // ...handle request
}
```
Only trust `x-forwarded-for` when your platform sets it (Vercel does); otherwise use the platform's documented client-IP header.

## Client-side handling

```ts
// In the TanStack Query retry function (see query-handling): never auto-retry 429 immediately
retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000) + Math.random() * 300,
```
Show a friendly "Please wait a moment" message, disable the submit button for the `Retry-After` duration on forms.

## Checklist

- [ ] Global per-IP limit on `/api`
- [ ] Strict limits on login (IP + account), signup, reset/OTP, uploads, expensive endpoints
- [ ] Shared Redis store in multi-instance/serverless deployments
- [ ] `trust proxy` / client IP extraction correct for the hosting setup
- [ ] 429 + `Retry-After` + RateLimit headers in problem+json shape
- [ ] Fail-open/closed decided per limiter; 429s logged and monitored
- [ ] Clients respect `Retry-After` and back off

## Related skills
`auth`, `backend-security`, `api-design`, `file-upload-security`, `caching`
