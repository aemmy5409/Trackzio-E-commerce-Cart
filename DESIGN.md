# DESIGN.md — Architectural Decisions

## 1. Directory Structure

```
src/
├── app.ts                      # Express bootstrap, global middleware, error handler
├── config/
│   ├── db.ts                   # Mongoose connection
│   └── swagger.ts              # OpenAPI 3.0 spec + component schemas
├── dtos/
│   ├── CreateUser.dto.ts       # DTO for POST /api/users
│   └── UpsertItem.dto.ts       # DTO for POST /api/carts/:userId/items
├── models/
│   ├── User.ts                 # User schema + IUser interface
│   └── Cart.ts                 # Cart + embedded CartItem schema + interfaces
├── controllers/
│   ├── user.controller.ts      # User handlers
│   └── cart.controller.ts      # Cart mutation + checkout handlers
├── routes/
│   ├── user.routes.ts          # Route declarations for /api/users (with @swagger JSDoc)
│   └── cart.routes.ts          # Route declarations for /api/carts (with @swagger JSDoc)
├── middleware/
│   ├── validate.ts             # class-validator + class-transformer DTO validation
│   ├── responseFormatter.ts    # Unified {statusCode, message, data} response envelope
│   └── rateLimiter.ts          # Three-tier IP rate limiting (Feature X)
└── services/
    └── pricing.service.ts      # Stateless promotional pricing engine
```

The project is written in **TypeScript** and compiled to `dist/` for production (`npm run build`). In development it runs directly via `ts-node` (`npm run dev`). Separation of concerns is enforced as: routes declare *what* URLs exist, controllers orchestrate *what happens*, models define *what is stored*, and services contain *pure business logic*.

---

## 2. Schema Decisions

### Why separate User and Cart documents?
Keeping User and Cart in separate collections gives us a clean tenant model: the User document holds identity data (name, email, UUID), while the Cart document holds mutable shopping state. This means:
- A user record is never mutated by cart operations (no write conflicts on user identity fields).
- Carts can be deleted by the TTL index without affecting user records.
- Querying a user's identity requires no cart join and vice-versa.

### Why embed CartItems inside the Cart document?
Items are always read and written together with their parent cart. There is no use case in this system for querying items across carts. Embedding avoids joins (MongoDB `$lookup`), keeps reads as single-document operations, and makes atomic updates natural. The practical upper bound on items per cart (typically < 100) is well within MongoDB's 16 MB document limit.

### One active cart per user (unique index on `Cart.userId`)
A strict `unique: true` index on `Cart.userId` ensures each user has exactly one cart document at any time. There is no ambiguity about which cart is "the" cart for a given user. If the index is ever violated (concurrent race), MongoDB rejects the second insert rather than creating a duplicate, which is the correct behaviour.

### Status field: `active` | `checked_out`
Rather than deleting a cart after checkout (which would destroy the record of what was purchased), the cart is soft-transitioned to `checked_out`. If the user adds items again after checkout, the controller resets the cart to `active` and clears the items, starting a fresh session. This approach:
- Preserves the checkout record until the TTL expires.
- Is idempotent: subsequent checkout attempts on an already-checked-out cart return a 400 with a clear message.

### Cart TTL (7-day expiry)
Every cart mutation refreshes `expiresAt` to 7 days in the future. MongoDB's TTL index deletes the document automatically when the deadline passes. This:
- Prevents unbounded accumulation of abandoned carts in the database.
- Is transparent to the API layer — no cron jobs, no scheduled tasks.
- Is operationally predictable: a user who hasn't touched their cart in 7 days gets a clean slate on next access (the controller re-creates an empty cart if none is found).

---

## 3. Session & Multi-Tenancy Strategy

The tenant identifier is a UUID v4 generated at `POST /api/users`. It is:
- Stored as `User.userId` (indexed string field, not the Mongo `_id`).
- Passed as a URL path parameter on all cart routes (`/api/carts/:userId/...`).
- Never stored in cookies or server memory.

**Why UUID over MongoDB ObjectId as the public key?**
`ObjectId` encodes a timestamp, making it trivially enumerable and potentially leaking user-creation timing. A UUID v4 is random and reveals no metadata. It is also the natural identifier to hand off when this service is eventually fronted by an auth layer — the UUID is what a JWT `sub` claim would carry.

**Assumption: no authentication in scope**
The spec asks for tenant isolation, not full authentication. The `userId` path parameter provides isolation (you only get access to the cart associated with that ID) without the complexity of token issuance and validation, which are out of scope for this assessment. Adding JWT middleware at the route level would be the natural production next step.

---

## 4. Validation Strategy

Validation is applied in two layers:

**Layer 1 — class-validator + class-transformer (application boundary)**
Each endpoint that accepts a body has a corresponding DTO class in `src/dtos/` decorated with class-validator decorators (`@IsString`, `@IsEmail`, `@IsNumber`, `@IsInt`, `@Min`, `@MaxLength`, `@IsPositive`). The generic `validateDto<T>(DtoClass)` middleware factory in `middleware/validate.ts` calls `plainToInstance` (class-transformer) then `validate` (class-validator) on every incoming request body:

- `excludeExtraneousValues: true` strips unknown fields before the body reaches the controller, preventing injection of unexpected properties.
- Validation errors are collected across all fields (`abortEarly: false` equivalent) and returned as a structured `400 Bad Request`:
  ```json
  { "statusCode": 400, "message": "Validation failed", "data": { "errors": ["price must be a positive number"] } }
  ```

**Layer 2 — Mongoose (persistence boundary)**
Mongoose schema validators (`required`, `min`, `minlength`, `match`, `enum`, custom `validate` functions) act as a second line of defence at the DB write boundary. This matters because tests, scripts, or future services may call Mongoose directly, bypassing the HTTP layer. Validation errors from Mongoose are caught by the global error handler in `app.ts` and surfaced as 400 responses.

**Why both?**
class-validator is more expressive for API contracts (decorator-based, composable, clear per-field messages). Mongoose ensures the database is never in an invalid state regardless of how data arrives. Defence in depth.

**Response envelope**
All responses — success, validation error, and server error — share a single shape via the `responseFormatter` middleware (`middleware/responseFormatter.ts`), which adds `res.sendSuccess()` and `res.sendError()` helpers to every request:
```json
{ "statusCode": 200, "message": "Success", "data": { ... } }
{ "statusCode": 404, "message": "User not found.", "data": null }
```
This ensures clients always receive a predictable, machine-parseable structure regardless of the error type.

---

## 5. Promotional Engine Design

The pricing engine (`services/pricing.service.ts`) is a pure function with no side effects. It takes an array of cart items and returns a complete pricing breakdown. This design means:
- It can be unit-tested without a database or HTTP server.
- The controller simply calls it and persists the decision (status change). The service never touches MongoDB.
- It can be swapped out or extended (e.g., coupon codes) without modifying controllers.

**Tier thresholds were chosen to:**
- Create genuine shopper incentive at realistic price points ($50, $100, $200).
- Have a meaningful gap between tiers so promotions feel earned, not trivial.

**Diversity bonus rationale:**
Rewarding category diversity encourages cross-category shopping, which increases average order value and reduces warehouse mono-picking costs. Two categories starts the bonus at a low barrier; four categories maxes it out, reflecting diminishing returns.

**25% hard cap:**
Without a cap, a Platinum-tier ($200+) cart with 4+ categories would receive 15% + 6% = 21%, which is within business tolerance. The cap is set at 25% to allow future promotion additions (e.g., a loyalty bonus) without risking margin erosion if multiple promotions stack.

---

## 6. Edge Cases Considered

| Scenario | Handling |
|---|---|
| `POST /items` on a checked-out cart | Cart is reset to `active`, items cleared; new item is added. Response is 201. |
| Duplicate `itemId` in same cart | Full upsert: all fields overwritten. `addedAt` is preserved from the original insertion. |
| Empty cart at checkout | 400 returned; cart status unchanged. |
| Double checkout | 400 returned on the second call; idempotent. |
| User not found on any cart route | 404 returned before any cart operation is attempted. |
| Cart document missing despite user existing | Controller re-creates an empty cart transparently. |
| Floating-point price arithmetic | All monetary values are rounded to 2 decimal places via `Math.round(n * 100) / 100`. |
| MongoDB TTL cleanup between request | If the cart has been TTL-deleted, `resolveUserAndCart` re-creates an empty one. |
| Concurrent duplicate user registration | MongoDB unique index on `email` rejects the second insert; global error handler returns 409. |

---

## 7. Architectural Trade-offs

| Decision | Trade-off |
|---|---|
| Embedded items (no separate Items collection) | Simple reads/writes, but cannot query items across carts without scanning all cart docs. Acceptable for this scope. |
| `userId` path param instead of JWT | Simple and transparent for an assessment; not safe for a public API without auth middleware added on top. |
| One cart per user (no cart history) | Clean model, but cart history after checkout is limited to the TTL window. A `CartHistory` collection could be added later. |
| Synchronous pricing calculation | Keeps the checkout handler simple. For complex promotion trees with database lookups this would need to be async. |
| In-memory rate limiting store | `express-rate-limit` defaults to an in-memory store. In a multi-instance deployment, a Redis store adapter (`rate-limit-redis`) must replace this to share counters across instances. |
