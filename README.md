# Trackzio Cart — Adaptive E-Commerce Cart Engine

A production-ready Shopping Cart microservice built with Node.js, Express, TypeScript, and MongoDB.

---

## Setup Instructions

### Prerequisites
- Node.js v18+
- MongoDB running locally or a MongoDB Atlas connection string

### Install & Run

```bash
# 1. Clone and enter the project
git clone <repo-url>
cd trackzio_cart

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env and set your MONGO_URI

# 4. Start the server
npm run dev    # development (ts-node, live TypeScript execution)
npm run build  # compile TypeScript → dist/
npm start      # production (runs compiled dist/app.js)
```

The server starts on `http://localhost:3000` by default.
The swagger docs starts on `http://localhost:3000/api/docs` by default.

### Environment Variables

| Variable    | Description                          | Default                                    |
|-------------|--------------------------------------|--------------------------------------------|
| `MONGO_URI` | MongoDB connection string (required) | `mongodb+srv://trackzio:q4v3pXz6uCeecWPQ@cluster0.fcngh9v.mongodb.net/trackzio_cart?appName=Cluster0`  |
| `PORT`      | HTTP port                            | `3000`                                     |

---

## Schema Layouts

### User
```json
{
  "userId":    "string (UUID v4, tenant identifier)",
  "name":      "string",
  "email":     "string (unique)",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### Cart
```json
{
  "userId":    "ObjectId → User",
  "status":    "'active' | 'checked_out'",
  "items":     [CartItem],
  "expiresAt": "Date (TTL — 7 days from last mutation)",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### CartItem (embedded sub-document)
```json
{
  "itemId":   "string (client-supplied product ID)",
  "name":     "string",
  "category": "string (normalized to lowercase)",
  "price":    "number (positive, max 2 decimal places)",
  "quantity": "integer (min 1)",
  "addedAt":  "Date"
}
```

---

## API Reference

All responses use a unified envelope:
```json
{ "statusCode": 200, "message": "Success", "data": { ... } }
```
Errors: `data` is `null` for most errors, or `{ "errors": [...] }` for validation failures.

Interactive documentation is available at **`GET /api/docs`** (Swagger UI).

### Health Check
```
GET /health
```

---

### Users

#### Create a User
```
POST /api/users
Content-Type: application/json

{
  "name":  "Ada Lovelace",
  "email": "ada@example.com"
}
```
**201 Response:**
```json
{
  "statusCode": 201,
  "message": "User created successfully.",
  "data": {
    "userId":    "550e8400-e29b-41d4-a716-446655440000",
    "name":      "Ada Lovelace",
    "email":     "ada@example.com",
    "createdAt": "2026-06-19T10:00:00.000Z"
  }
}
```
> The returned `userId` is your tenant key — pass it in all cart endpoints.

**400 Validation failure:**
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "data": { "errors": ["Invalid email format", "Name is required"] }
}
```

#### Get a User
```
GET /api/users/:userId
```

---

### Cart

All cart endpoints are scoped to a user via `:userId` (the UUID returned at registration).

#### View Cart
```
GET /api/carts/:userId
```
**200 Response:**
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "cartId": "64abc...", "userId": "550e8400-...",
    "status": "active", "itemCount": 2,
    "items": [ { "itemId": "SKU-001", "name": "Wireless Keyboard", "category": "electronics", "price": 49.99, "quantity": 2, "addedAt": "..." } ],
    "expiresAt": "2026-06-27T10:00:00.000Z",
    "updatedAt": "2026-06-19T10:00:00.000Z"
  }
}
```

#### Add or Update an Item
Upserts by `itemId`. If the item exists, all fields are overwritten. If the cart was previously checked out, adding a new item resets it to `active`.
```
POST /api/carts/:userId/items
Content-Type: application/json

{
  "itemId":   "SKU-001",
  "name":     "Wireless Keyboard",
  "category": "Electronics",
  "price":    49.99,
  "quantity": 2
}
```
**201** on new item, **200** on update. Response `data` contains `{ cartId, itemCount, items }`.

#### Remove an Item
```
DELETE /api/carts/:userId/items/:itemId
```

#### Checkout Summary
Returns pricing with all active promotions applied. Marks the cart as `checked_out`.
```
GET /api/carts/:userId/checkout
```
**200 Response:**
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "cartId":            "64abc...",
    "userId":            "550e8400-...",
    "checkedOutAt":      "2026-06-19T12:00:00.000Z",
    "itemCount":         3,
    "subtotal":          120.00,
    "tier":              "Gold",
    "tierDiscount":      0.10,
    "uniqueCategories":  ["electronics", "accessories"],
    "diversityBonus":    0.02,
    "totalDiscountRate": 0.12,
    "discountAmount":    14.40,
    "total":             105.60,
    "appliedPromotions": [
      {
        "type":        "tier",
        "name":        "Gold Tier",
        "rate":        0.10,
        "description": "Cart value of $120 qualifies for the Gold tier (10% off)"
      },
      {
        "type":        "diversity",
        "name":        "Category Diversity Bonus",
        "rate":        0.02,
        "description": "2 unique categories unlock a 2% diversity bonus"
      }
    ]
  }
}
```

---

## Session Strategy Rationale

Users are identified by a UUID (`userId`) generated at registration time. This UUID is the **tenant key** — it scopes all cart operations. It is passed as a URL path parameter rather than a session cookie or header because:

1. **Stateless** — the server holds no session state; every request is self-contained.
2. **Explicit** — the tenant identity is visible in the URL, making the multi-tenancy boundary clear in logs, debug traces, and test fixtures.
3. **Scope-correct** — each `userId` maps to exactly one active cart at a time via a unique index on `Cart.userId`.

In a production deployment this would be replaced by JWT-based authentication (the `userId` would be extracted from a verified token), but the tenant-isolation logic is identical.

---

## Promotional Tier Formula

Promotions are composed of two independent axes:

### Axis 1 — Value Tier (based on subtotal)

| Tier     | Minimum Cart Value | Discount |
|----------|--------------------|----------|
| Bronze   | $0                 | 0%       |
| Silver   | $50                | 5%       |
| Gold     | $100               | 10%      |
| Platinum | $200               | 15%      |

### Axis 2 — Category Diversity Bonus (based on unique categories)

| Unique Categories | Bonus |
|-------------------|-------|
| 1                 | 0%    |
| 2                 | +2%   |
| 3                 | +4%   |
| 4+                | +6%   |

### Composition Formula

```
subtotal         = Σ (item.price × item.quantity)
tierRate         = tier(subtotal).discount
diversityBonus   = diversityBonus(count(uniqueCategories))
totalRate        = min(tierRate + diversityBonus, 0.25)   ← hard-capped at 25%
discountAmount   = round(subtotal × totalRate, 2)
total            = subtotal − discountAmount
```

The 25% cap prevents pathological stacking scenarios where high-value, highly-diverse carts receive an unsustainable discount.

---

## Feature X — Rate Limiting

### What was added
Three tiers of IP-based rate limiting are applied via `express-rate-limit`:

| Limiter          | Applies to                        | Limit              |
|------------------|-----------------------------------|--------------------|
| `generalLimiter` | All routes (global baseline)      | 100 req / 15 min   |
| `mutationLimiter`| POST users, POST/DELETE cart items| 30 req / 15 min    |
| `checkoutLimiter`| GET checkout                      | 20 req / 15 min    |

Rate-limit headers (`RateLimit-*`) are sent with every response so clients can self-throttle. Responses on limit breach return a structured JSON body (not HTML) consistent with the API's error contract.

### Why it was added
Without rate limiting, a single malicious or buggy client can:
- Exhaust MongoDB write throughput by flooding the item ingestion endpoint.
- Trigger repeated pricing computation on checkout at no cost.
- Enumerate valid userIds through brute-force.

Stricter limits on write and checkout routes (vs. reads) reflect real-world threat models: writes are more expensive server-side and more damaging if abused. This is standard practice before any public-facing API is deployed.
