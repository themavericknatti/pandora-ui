# Pandora Books — PHP REST API Build Specification (v1)

> **Read me first — directive for AI coding agents and developers**
>
> This document is the single source of truth for building the Pandora Books REST API inside the existing **custom PHP framework**. Read the entire document before writing code.
>
> - **Use the existing custom framework.** Do **not** introduce Laravel, Symfony, Lumen, Slim, CodeIgniter, or any other framework/library that replaces it.
> - **Adapt, do not fight, the framework.** If the framework has its own router, middleware, container, ORM, validator, migrations, events, queue, or logger, use them. Only build small support classes where the framework has no equivalent.
> - **Complete the implementation in phases** (Section 12). Do not stop at scaffolding; implement the migrations, models/repositories, services, routes, middleware, validation, resources, policy checks, tests, and OpenAPI documentation.
> - **Never put business logic in controllers.** Controllers validate/authorize input, delegate to services, and return resources.
> - **Never trust `vendor_id` or prices from the client.** Scope all vendor data from the authenticated user and compute money/stock server-side.
> - **Never return raw database rows.** Always map through API Resource classes.
> - **Do not break the existing HTML pages.** The API is additive under `/api/v1`; HTML pages can remain static/demo until wired to the API.
> - When the framework's exact convention is unknown, choose the closest match, keep the same separation of concerns, and record the assumption in `API_IMPLEMENTATION_NOTES.md`.

---

## Table of Contents

1. [Product Context & Scope](#1-product-context--scope)
2. [Framework Discovery Checklist](#2-framework-discovery-checklist)
3. [API Conventions & Contract](#3-api-conventions--contract)
4. [Querying: Filtering, Sorting, Search, Pagination, Includes](#4-querying-filtering-sorting-search-pagination-includes)
5. [Authentication, Roles & Multi-Tenancy](#5-authentication-roles--multi-tenancy)
6. [Domain Model, Database Schema & Invariants](#6-domain-model-database-schema--invariants)
7. [Endpoint Reference (v1)](#7-endpoint-reference-v1)
8. [Implementation Architecture for the Custom Framework](#8-implementation-architecture-for-the-custom-framework)
9. [Security Requirements](#9-security-requirements)
10. [Performance, Caching & Observability](#10-performance-caching--observability)
11. [Testing & Acceptance Criteria](#11-testing--acceptance-criteria)
12. [Phased Implementation Plan](#12-phased-implementation-plan)
13. [Definition of Done](#13-definition-of-done)
14. [Appendices](#14-appendices)

---

## 1. Product Context & Scope

Pandora Books is a multi-tenant bookkeeping/POS web app with two surfaces:

- **Vendor app** (`home.html`, `inventory.html`, `categories.html`, `sales.html`, `customers.html`, `expenses.html`, `reports.html`, `auth/*.html`)
- **Admin console** (`admin/index.html`, `admin/vendors.html`, `admin/finance.html`, `admin/categories.html`, `admin/plans.html`, `admin/reports.html`, `admin/super-admin.html`, `admin/support.html`)

### Core user stories

| Actor | Needs |
|---|---|
| Vendor owner | Register a store, manage catalog/categories, record sales and payments, manage customers and receivables, track expenses/bills, view dashboard and reports, receive alerts, manage store profile |
| Operations admin | View/approve/reject/suspend/reactivate vendor stores, review vendor-managed categories (read-only), manage support tickets and platform broadcasts |
| Finance admin | Manage platform/vendor treasury, append ledger entries, process withdrawals, configure fees/minimum withdrawal, manage subscription plans and billing, view platform statements |
| Super admin | Everything above plus create/disable admin staff, change roles, view immutable audit logs |
| API client | Consume a predictable, versioned, documented, paginated/filterable/sortable/searchable JSON API with strong auth and tenant isolation |

### Modules in scope

1. Authentication & sessions/tokens
2. Vendor store profile & dashboard
3. Store categories (vendor-managed)
4. Products/services/subscriptions & stock/inventory movements
5. Customers & receivables/statements
6. Sales/invoices, line items, payments, receipts
7. Expenses & supplier bills
8. Notifications/alerts
9. Vendor reports
10. Admin dashboard, vendors, read-only categories, treasury/ledger/withdrawals, fee settings, subscription plans & billing, financial statements, support tickets & broadcasts, staff & audit logs
11. System metadata, health checks, OpenAPI docs

### Out of scope for v1 (leave extension points)

- Real payment-gateway capture (record external payments only; store references/verification status)
- Full accounting journals (use ledger + derived statements)
- Multi-currency conversion (store per-vendor currency; default `USD`; design for future FX)
- Multi-warehouse stock (single stock location per vendor in v1)
- Async file processing, webhooks, and public marketplace APIs

---

## 2. Framework Discovery Checklist

Before coding, inspect the custom framework and record answers in `API_IMPLEMENTATION_NOTES.md`.

| Capability | What to find | If missing |
|---|---|---|
| PHP version | Minimum 8.1+ preferred; use strict types | Add `declare(strict_types=1);` to new files |
| Entry point | `index.php`, `public/index.php`, front controller | Create one API front controller if required by framework |
| Router | Route registration syntax, groups, prefixes, route params, middleware attachment | Add a small router wrapper only if necessary |
| Middleware | Request/response objects, pipeline order, short-circuiting | Implement PSR-style middleware interfaces locally |
| Container/DI | Autowiring or service bindings | Use explicit factory/registry |
| Request/Response | Custom classes or PSR-7 | Wrap superglobals into an immutable request DTO; never use globals inside controllers |
| Database | PDO wrapper, ORM, query builder, connection config | Use PDO with prepared statements; build a tiny query executor |
| Migrations | Migration folder/command/table naming | Add timestamped SQL migrations + runner if absent |
| Validation | Existing validator or manual | Build `Validator` with rules in Section 8 |
| Config/Env | Config files, `.env` loader | Read env vars via existing config; never hardcode secrets |
| Auth/session | Existing session/user support | Implement token auth tables/middleware from Section 5 |
| Logging | Logger interface | Add structured JSON logger to file/stderr |
| Queue | Job/queue system | Use transactional outbox table + CLI worker command; fallback synchronous with clear failure handling |
| Testing | PHPUnit/Pest/custom harness | Add PHPUnit if allowed; otherwise create a minimal HTTP test runner |
| CLI | Artisan-like command runner | Use `php bin/console`/existing CLI for migrations, seeders, overdue job |

**Hard rule:** Do not replace or wrap the framework in a competing framework. The API must look native to this codebase.

---

## 3. API Conventions & Contract

### 3.1 Base URL & versioning

- Base URL: `https://{host}/api/v1`
- Version lives in the URL path: `/api/v1/...`
- **Versioning policy**
  - Additive changes (new optional fields, new endpoints, new optional filters) do not bump the version.
  - Breaking changes require `/api/v2`.
  - Deprecated endpoints/fields return headers `Deprecation: true`, `Sunset: <HTTP-date>`, `Link: <successor>; rel="successor-version"` and are documented in `CHANGELOG-API.md`.
- Default response content type: `application/json; charset=utf-8`
- Errors: `application/problem+json`
- CSV export on report endpoints: `text/csv; charset=utf-8`

### 3.2 JSON rules

| Rule | Convention |
|---|---|
| Key casing | `snake_case` |
| Resource IDs | Opaque strings (ULID, 26 chars). Never expose auto-increment IDs. |
| Timestamps | ISO-8601 UTC with `Z`, e.g. `2026-12-21T18:30:00Z` |
| Date-only fields | `YYYY-MM-DD`, interpreted in the vendor store's timezone for vendor-scoped queries |
| Money | Decimal **strings** with 2 decimal places, e.g. `"578.00"`; never floats. Each monetary resource/response includes `currency` (ISO 4217, e.g. `"USD"`). Internal calculation must use integer minor units or `bcmath`, never floats. |
| Percentages | Decimal strings or numbers with 2 decimals; document precision (e.g. `"37.72"`). |
| Booleans | Native `true` / `false` |
| Nulls | Explicit `null`; do not omit nullable fields in resource responses |
| Empty collections | `[]`, never `null` |
| Enums | Lowercase `snake_case` strings with documented allowed values |
| Unknown request fields | Rejected with `422 VALIDATION_ERROR` (strict validation; no silent mass assignment) |

### 3.3 Response envelopes

**Single resource**

```json
{
  "data": {
    "id": "01JFB2K9Z6Q3M8W1T7Y4R5V2NA",
    "name": "Wireless POS Terminal"
  },
  "meta": {
    "request_id": "01JFB2K9Z6Q3M8W1T7Y4R5V2NB"
  }
}
```

**Collection**

```json
{
  "data": [],
  "meta": {
    "request_id": "01JFB2K9Z6Q3M8W1T7Y4R5V2NB",
    "pagination": {
      "mode": "page",
      "page": 1,
      "per_page": 20,
      "total": 4,
      "last_page": 1,
      "has_previous": false,
      "has_next": false
    }
  },
  "links": {
    "self": "https://api.example.com/api/v1/products?page=1&per_page=20",
    "first": "https://api.example.com/api/v1/products?page=1&per_page=20",
    "prev": null,
    "next": null,
    "last": "https://api.example.com/api/v1/products?page=1&per_page=20"
  }
}
```

**Error (RFC 9457 Problem Details style)**

```json
{
  "type": "https://api.pandorabooks.app/problems/validation-error",
  "title": "Validation Error",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "detail": "The submitted data is invalid.",
  "instance": "/api/v1/sales",
  "errors": {
    "customer_id": ["The selected customer does not exist."],
    "items.0.quantity": ["Quantity must be at least 1."]
  },
  "meta": {
    "request_id": "01JFB2K9Z6Q3M8W1T7Y4R5V2NB"
  }
}
```

- Never leak stack traces, SQL, file paths, or internal exception messages in production.
- `meta.request_id` must be present on every success and error response and match `X-Request-ID`.

### 3.4 HTTP methods & status codes

| Method | Usage |
|---|---|
| `GET` | Safe read; no side effects |
| `POST` | Create resource or domain action |
| `PATCH` | Partial update (only fields supplied) |
| `PUT` | Full replacement (avoid unless needed) |
| `DELETE` | Archive/delete; `204 No Content` on success |

| Status | Meaning |
|---|---|
| `200 OK` | Successful read/update/action |
| `201 Created` | Resource created; include `Location` header |
| `202 Accepted` | Async work queued (broadcast, send receipt/notification) |
| `204 No Content` | Successful delete |
| `400 Bad Request` | Malformed JSON/request syntax |
| `401 Unauthorized` | Missing/invalid/expired token |
| `403 Forbidden` | Authenticated but lacking role/ability or tenant access |
| `404 Not Found` | Missing resource **or resource outside tenant scope** (do not reveal existence) |
| `405 Method Not Allowed` | Include `Allow` header |
| `409 Conflict` | Domain/state conflict (duplicate SKU, insufficient stock, idempotency conflict, invalid transition) |
| `410 Gone` | Removed/deprecated endpoint |
| `412 Precondition Failed` | `If-Match` mismatch |
| `413 Payload Too Large` | Body over limit |
| `415 Unsupported Media Type` | Wrong content type |
| `422 Unprocessable Entity` | Validation / invalid query parameters |
| `429 Too Many Requests` | Include `Retry-After` |
| `500 Internal Server Error` | Unexpected error |
| `503 Service Unavailable` | Maintenance/dependency down |

### 3.5 Error code catalog

Use these stable `code` values. `detail` is human-readable; `errors` is field-keyed for validation.

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Validation failure |
| `INVALID_QUERY_PARAMETER` | 422 | Unknown/disallowed query param, filter, sort, include, fieldset |
| `INVALID_CURSOR` | 422 | Malformed, tampered, or sort-mismatched cursor |
| `SEARCH_QUERY_TOO_SHORT` | 422 | `search` below minimum length |
| `UNAUTHENTICATED` | 401 | No token |
| `TOKEN_EXPIRED` | 401 | Expired access/refresh token |
| `TOKEN_REVOKED` | 401 | Revoked/logout token |
| `INVALID_CREDENTIALS` | 401 | Wrong email/password |
| `ACCOUNT_LOCKED` | 423 | Too many failed login attempts |
| `EMAIL_NOT_VERIFIED` | 403 | Action requires verified email |
| `FORBIDDEN` | 403 | Role/ability/policy denied |
| `STORE_SUSPENDED` | 403 | Vendor store suspended/rejected |
| `NOT_FOUND` | 404 | Resource not found / not in tenant scope |
| `METHOD_NOT_ALLOWED` | 405 | Route exists for another method |
| `ROUTE_NOT_FOUND` | 404 | Unknown route |
| `DUPLICATE_RESOURCE` | 409 | Unique constraint (email, SKU, category name, customer phone) |
| `INSUFFICIENT_STOCK` | 409 | Sale/adjustment would make stock negative |
| `STOCK_NOT_TRACKED` | 422 | Stock adjustment on service/subscription |
| `INVALID_STATE_TRANSITION` | 409 | Illegal status transition (sale/expense/vendor/withdrawal) |
| `SALE_NOT_EDITABLE` | 409 | Editing issued/cancelled sale via PATCH |
| `PAYMENT_EXCEEDS_BALANCE` | 422 | Payment amount > balance due |
| `REFUND_REQUIRED` | 409 | Cancel/void of paid sale needs refund handling |
| `CATEGORY_IN_USE` | 409 | Only when endpoint explicitly blocks delete |
| `CUSTOMER_HAS_OPEN_BALANCE` | 409 | Deleting customer with open AR |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Same key + different payload |
| `IDEMPOTENCY_IN_PROGRESS` | 409 | Same key currently executing |
| `INSUFFICIENT_WALLET_BALANCE` | 409 | Debit/hold exceeds available wallet balance |
| `RATE_LIMITED` | 429 | Rate limit exceeded |
| `PAYLOAD_TOO_LARGE` | 413 | Body/file too large |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Not JSON/multipart |
| `INTERNAL_ERROR` | 500 | Unhandled error |
| `SERVICE_UNAVAILABLE` | 503 | DB/queue/dependency down |

### 3.6 Required request/response headers

**Request**

| Header | Required | Notes |
|---|---|---|
| `Accept` | Recommended | Must accept `application/json` or `*/*`; otherwise `406` (allow `application/problem+json` for errors) |
| `Content-Type` | POST/PATCH/PUT | `application/json`; `multipart/form-data` for uploads |
| `Authorization` | Protected routes | `Bearer <access_token>` |
| `X-Request-ID` | Optional | Client-provided correlation ID (validate `[A-Za-z0-9._-]{8,64}`); otherwise generate ULID |
| `Idempotency-Key` | Required on idempotent mutations | `[A-Za-z0-9._-]{8,80}`. Required for `POST /sales`, `POST /sales/{id}/payments`, `POST /admin/vendors/{id}/wallet-adjustments`, `POST /wallet/withdrawals`. Optional on other POST. |
| `Accept-Language` | Optional | `en` default; reserve for i18n |
| `If-Match` | Optional | ETag/version optimistic locking where supported |
| `X-Timezone` | Optional | Client display timezone; server business logic still uses store timezone |

**Response**

| Header | Notes |
|---|---|
| `Content-Type` | `application/json; charset=utf-8` / `application/problem+json` / `text/csv` |
| `X-Request-ID` | Echo/generated request ID |
| `Location` | On `201` and `202` where a resource/status URL exists |
| `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` | On throttled routes and when near limit |
| `Cache-Control` | `no-store, private` on all authenticated/personal responses (default) |
| `ETag` | Optional for expensive read endpoints/reports; pair with `If-None-Match` |
| `Deprecation`, `Sunset`, `Link` | On deprecated endpoints |

### 3.7 Request size & payload limits

- JSON body: max 1 MB default; 5 MB absolute max (413 otherwise).
- Multipart uploads: max 10 MB per file; allow only `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; verify MIME by content, not extension.
- Query string: max 2,048 characters.
- `per_page` max 100 (reports/export may allow `limit` up to 1000 with explicit cap).
- Items per sale: max 100 lines.

### 3.8 Idempotency

- Required on `POST /sales`, `POST /sales/{id}/payments`, `POST /admin/vendors/{id}/wallet-adjustments`, `POST /wallet/withdrawals`.
- Store `(user_id, idempotency_key)` with method, path, canonical request hash (SHA-256 of sorted JSON), status, response headers/body, `created_at`, `expires_at` (24 hours).
- First request: acquire lock (insert with `in_progress`), execute, persist response.
- Repeat with same hash: return stored response + `Idempotent-Replayed: true`.
- Same key, different hash: `409 IDEMPOTENCY_KEY_REUSED`.
- Concurrent same key while in progress: `409 IDEMPOTENCY_IN_PROGRESS` with `Retry-After: 1`.

### 3.9 Rate limiting

Suggested defaults (bucket by user ID when authenticated, else IP + route):

| Group | Limit |
|---|---|
| `POST /auth/login`, `/auth/forgot-password`, `/auth/reset-password` | 10/min per IP + 5/15 min per email; lockout after 5 failed logins for 15 min |
| `POST /auth/register` | 5/hour per IP |
| General authenticated API | 120 requests/min per user |
| Report/export endpoints | 20/min per user |
| Admin mutations | 60/min per admin user |
| File uploads | 20/min per user |

Return `429` with `Retry-After` and `RATE_LIMITED`.

---

## 4. Querying: Filtering, Sorting, Search, Pagination, Includes

Every list endpoint MUST use one shared query engine. Never hand-roll ad-hoc parsing inside controllers.

### 4.1 Canonical query parameters

| Param | Format | Notes |
|---|---|---|
| `page` | integer ≥ 1 | Page mode. Default 1. Mutually exclusive with `cursor`. Ignored when `cursor` is supplied. |
| `per_page` | integer 1..100 | Default 20 (endpoint may lower max). |
| `cursor` | opaque string | Cursor mode. Encode HMAC-signed payload of sort tuple + tiebreaker ID; invalid/tampered → `422 INVALID_CURSOR`. |
| `sort` | `field,-field2` | Up to 5 fields; `-` means descending. Always append a stable tiebreaker (`id`/`-id`) if not present. Invalid field → `422 INVALID_QUERY_PARAMETER`. |
| `search` | string 2..120 chars | Trimmed; lowercased; split into max 5 terms; every term must match at least one endpoint-defined searchable field (AND across terms, OR across fields). Escape `%`, `_`, `\` in LIKE patterns. |
| `filter[field]` | scalar / comma list | Equality by default. Multiple values comma-separated mean `IN`. |
| `filter[field][op]` | operator | `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`, `contains`, `is_null`. Only operators allowed per endpoint/type. |
| `include` | comma list | Whitelisted relations, max depth 2, e.g. `customer,items,items.product,payments`. |
| `fields[resource]` | comma list | Sparse fieldsets, e.g. `fields[products]=id,name,sku,sell_price`. `id` always returned. |
| `with_summary` | boolean | For selected finance list endpoints; adds filter-aware totals to `meta.summary`. |

- Unknown top-level query params → `422 INVALID_QUERY_PARAMETER` with detail listing allowed params.
- Unknown filter field / sort field / include / fieldset field → `422 INVALID_QUERY_PARAMETER` (with `errors` map).
- Boolean query values: accept `true/false/1/0`, normalize.
- Repeated bracket arrays: `filter[status][in]=paid,pending`.
- Escape all LIKE special chars and always bind values as SQL parameters.

### 4.2 Pagination modes

**Page mode** (default; used by admin tables and UI that shows totals)

- Request: `?page=2&per_page=20`
- Response `meta.pagination`: `{ mode: "page", page, per_page, total, last_page, has_previous, has_next }`
- Response `links`: `self`, `first`, `prev`, `next`, `last`
- Guard deep offsets: if `page * per_page > 10,000`, return `422` with detail to use cursor mode.

**Cursor mode** (preferred for large feeds/timelines/sync)

- Request: `?cursor=<opaque>&per_page=50`
- Response `meta.pagination`: `{ mode: "cursor", per_page, next_cursor, prev_cursor, has_next, has_previous }`
- Cursor encodes `{sort_field: value, id: last_id, direction, sort_signature}` signed with HMAC-SHA256 using an app key; changing `sort` invalidates the cursor.
- Only allow cursor mode on endpoints declared cursor-capable (sales, expenses, notifications, audit logs, ledger).

### 4.3 Sorting

- `sort=name` → ascending; `sort=-name` → descending.
- Multi-sort: `sort=-issued_at,invoice_number`.
- Always deterministic: append `id` (ASC for ASC last field, DESC for DESC last field) as tiebreaker.
- Sort fields are mapped from API names to qualified DB columns via an allowlist — never pass user input as a column name.
- Endpoint-specific sort whitelists are listed in Section 7.

### 4.4 Filtering operators

| Operator | SQL semantics | Example |
|---|---|---|
| `eq` (default) | `=` | `filter[status]=paid` |
| `ne` | `!=` | `filter[status][ne]=cancelled` |
| `in` | `IN (...)` | `filter[status][in]=paid,pending` |
| `not_in` | `NOT IN (...)` | `filter[type][not_in]=subscription` |
| `gt`, `gte`, `lt`, `lte` | comparison | `filter[total][gte]=500` |
| `contains` | escaped `LIKE %value%` (only fields marked searchable/contains-allowed) | `filter[payee][contains]=hero` |
| `is_null` | `IS NULL` / `IS NOT NULL` | `filter[category_id][is_null]=true` |

- Date range convention: `filter[issued_at][gte]=2026-12-01&filter[issued_at][lte]=2026-12-31`.
- Date-only values on vendor-scoped endpoints use the store timezone; timestamps are UTC.
- Ignore `null` or empty-string filter values? **No** — empty values are validation errors unless `is_null`. Clients should omit unused filters.

### 4.5 Search behavior

- `search` is full-text-ish across a fixed allowlist of columns per endpoint (listed in Section 7).
- Prefer a full-text index (MySQL `FULLTEXT`/InnoDB or PostgreSQL `tsvector`) where available; otherwise use escaped `LIKE '%term%'` on indexed columns with a documented note.
- Multi-word search: split on whitespace; each term must match at least one column (AND between terms).
- `search` is case-insensitive; minimum length 2 → `422 SEARCH_QUERY_TOO_SHORT`.
- Never interpolate search terms into SQL.

### 4.6 Includes & sparse fieldsets

- `include` must be allowlisted per endpoint; otherwise `422 INVALID_QUERY_PARAMETER`.
- Nested includes limited to depth 2 (`items.product` allowed; `items.product.category` not).
- Implement includes via eager loading (separate `IN (...)` queries) to avoid N+1 and duplicate rows. Do not JOIN to-one relations into the paginated root query without deduplication.
- `fields[resource]` only narrows output; authorization and include loading remain unchanged. Invalid field → `422`.

### 4.7 Computed fields & aggregates

- Derived values (e.g., sale `status`, product `stock_status`, customer `open_balance`, `lifetime_spend`) are computed server-side and included in resource responses.
- For list sorting/filtering on computed fields, implement via documented SQL expressions/correlated subqueries with indexes; never compute in PHP after pagination.
- `with_summary=true` (sales, expenses, admin ledger, admin vendors) returns filter-aware aggregates in `meta.summary`, computed from the same filters **without** pagination limits.

---

## 5. Authentication, Roles & Multi-Tenancy

### 5.1 Token model

- Use **opaque bearer access tokens** (random 32+ bytes, returned once) stored as SHA-256 hash in `api_tokens`; never store plaintext.
- Access token TTL: 60 minutes (configurable). Refresh token TTL: 30 days, rotating on every refresh; reuse of a rotated refresh token revokes the token family.
- Payloads never contain the token hash; `Authorization: Bearer <token>` on every protected request.
- Optionally support session-cookie auth for same-origin browser SPA later; if cookie auth is enabled, enforce CSRF token (`X-CSRF-TOKEN`) and `SameSite=Lax/Strict`, `Secure`, `HttpOnly`. Bearer tokens are the primary contract.
- Password hashing: `PASSWORD_ARGON2ID` where available, fallback `PASSWORD_BCRYPT` with cost ≥ 12. Password minimum 8 chars, max 128, reject breached/common passwords minimally via strength check.
- Verify email before critical actions? Registration returns tokens; unverified users may access core API unless `require_email_verification` setting is enabled (default allow, mark `email_verified_at`).
- Every token includes `abilities` (array of permission strings); middleware checks `role` and `abilities`.

### 5.2 Roles

| Role | Description |
|---|---|
| `vendor_owner` | Owns a vendor store; full access to own store data only |
| `admin_operations` | Operations admin: vendor approvals/suspensions, read-only vendor categories, support tickets, broadcasts, read reports |
| `admin_finance` | Finance admin: treasury/ledger, wallet adjustments, withdrawals, fee settings, plans/billing, statements; read vendors |
| `super_admin` | All permissions + staff/role management + audit logs + platform settings |

### 5.3 Abilities (examples)

```
store:read, store:write
categories:read, categories:write
products:read, products:write, inventory:adjust
customers:read, customers:write
sales:read, sales:write, payments:write, receipts:read
expenses:read, expenses:write
reports:read
notifications:read, notifications:write
wallet:read, withdrawals:request

admin:vendors:read, admin:vendors:manage
admin:categories:read
admin:finance:read, admin:finance:manage
admin:settings:read, admin:settings:manage
admin:plans:read, admin:plans:manage
admin:reports:read
admin:support:read, admin:support:manage
admin:broadcasts:read, admin:broadcasts:manage
super:staff:manage
super:audit:read
```

### 5.4 Tenant isolation (critical)

- Every vendor-owned table has `vendor_id`.
- Resolve vendor scope **only** from the authenticated user:
  - `vendor_owner`: `vendor_id = user.vendor_id`
  - admin roles: platform-wide access as permitted by role/policy; if an admin accesses a vendor-scoped subresource, it must be explicit in policy.
- Never accept `vendor_id` in request bodies for vendor endpoints (reject unknown field). For admin filters, `filter[vendor_id]` is allowed and validated.
- A resource that exists but belongs to another vendor must return `404 NOT_FOUND` (not `403`) to prevent enumeration.
- Enforce tenant scope in repository/service queries AND policy checks (defense in depth).
- Vendor store status: if `suspended` or `rejected`, block all vendor data operations with `403 STORE_SUSPENDED` except `GET /auth/me`, `POST /auth/logout`, `PATCH /auth/me`, and billing/support read endpoints if allowed.

### 5.5 Access matrix (summary)

| Area | vendor_owner | admin_operations | admin_finance | super_admin |
|---|:---:|:---:|:---:|:---:|
| Own store/products/sales/customers/expenses/reports | ✅ | ❌ | ❌ | ✅ |
| Vendor categories (write) | ✅ own | ❌ | ❌ | ✅ |
| Admin vendors approve/suspend | ❌ | ✅ | ❌ | ✅ |
| Admin categories (read-only) | ❌ | ✅ | ✅ | ✅ |
| Treasury/ledger/wallet adjustments/withdrawals | ❌ | ❌ | ✅ | ✅ |
| Fee/payout settings | ❌ | ❌ | ✅ | ✅ |
| Subscription plans & billing | ❌ | read | ✅ | ✅ |
| Platform statements/reports | ❌ | read | ✅ | ✅ |
| Support tickets & broadcasts | ❌ (vendor can open own ticket) | ✅ | ✅ | ✅ |
| Staff & roles | ❌ | ❌ | ❌ | ✅ |
| Audit logs | ❌ | ❌ | ❌ | ✅ |

---

## 6. Domain Model, Database Schema & Invariants

### 6.1 Storage conventions

- Engine: InnoDB, `utf8mb4`, collation `utf8mb4_unicode_ci` (or engine-appropriate equivalent).
- Primary keys: `id CHAR(26)` ULID. If existing tables use BIGINT, add a public ULID column (`public_id CHAR(26) UNIQUE`) and expose only that. Never expose sequential IDs.
- All tables: `created_at DATETIME(3)`, `updated_at DATETIME(3)`; soft deletes via `deleted_at DATETIME(3) NULL` where noted.
- Money columns: `DECIMAL(14,2)` (prices `DECIMAL(12,2)`); timestamps stored UTC.
- FKs are enforced; index every FK and every filter/sort column in Section 7.

### 6.2 Tables

#### `users`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | ULID |
| vendor_id | CHAR(26) NULL FK vendors.id | NULL for admin users |
| name | VARCHAR(120) NOT NULL | |
| email | VARCHAR(190) NOT NULL UNIQUE | lowercase |
| phone | VARCHAR(32) NULL | E.164 preferred |
| password_hash | VARCHAR(255) NOT NULL | Argon2id/bcrypt |
| role | ENUM('vendor_owner','admin_operations','admin_finance','super_admin') NOT NULL | |
| status | ENUM('active','pending_verification','disabled') DEFAULT 'active' | |
| email_verified_at | DATETIME(3) NULL | |
| last_login_at | DATETIME(3) NULL | |
| created_at, updated_at, deleted_at | DATETIME(3) | |

Indexes: `UNIQUE(email)`, `INDEX(vendor_id)`, `INDEX(role, status)`.

#### `vendors` (stores)
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| code | VARCHAR(20) NOT NULL UNIQUE | e.g. `VND-101` |
| name | VARCHAR(160) NOT NULL | Store/business name |
| slug | VARCHAR(180) NOT NULL UNIQUE | |
| owner_name | VARCHAR(120) NOT NULL | |
| email | VARCHAR(190) NULL | |
| phone | VARCHAR(32) NULL | WhatsApp number |
| address | VARCHAR(255) NULL | |
| currency | CHAR(3) NOT NULL DEFAULT 'USD' | |
| timezone | VARCHAR(64) NOT NULL DEFAULT 'UTC' | IANA timezone |
| status | ENUM('pending','active','suspended','rejected') DEFAULT 'pending' | |
| kyc_status | ENUM('pending','verified','rejected') DEFAULT 'pending' | |
| subscription_plan_id | CHAR(26) NULL FK subscription_plans.id | |
| plan_renews_at | DATE NULL | |
| wallet_balance | DECIMAL(14,2) NOT NULL DEFAULT 0.00 | Cache of ledger; updated transactionally |
| settings | JSON NULL | Store preferences/flags |
| approved_at, suspended_at, deleted_at | DATETIME(3) NULL | |
| created_at, updated_at | DATETIME(3) | |

Indexes: `UNIQUE(code)`, `UNIQUE(slug)`, `INDEX(status)`, `INDEX(created_at)`.

#### `categories` (vendor-managed)
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id ON DELETE CASCADE | |
| name | VARCHAR(80) NOT NULL | |
| slug | VARCHAR(100) NOT NULL | |
| position | SMALLINT NOT NULL DEFAULT 0 | |
| created_at, updated_at | DATETIME(3) | |

Constraints: `UNIQUE(vendor_id, slug)`, `UNIQUE(vendor_id, name)`, `INDEX(vendor_id, position)`.

#### `products`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| category_id | CHAR(26) NULL FK categories.id ON DELETE SET NULL | |
| name | VARCHAR(140) NOT NULL | |
| sku | VARCHAR(64) NOT NULL | |
| type | ENUM('product','service','subscription') NOT NULL DEFAULT 'product' | |
| description | TEXT NULL | |
| cost_price | DECIMAL(12,2) NULL | Cost/COGS snapshot source |
| sell_price | DECIMAL(12,2) NOT NULL | Must be ≥ 0 |
| unit | VARCHAR(24) NULL | e.g. `/hr`, `/pkg`, `/mo` or `pcs` |
| stock_tracked | TINYINT(1) NOT NULL DEFAULT 1 | false for service/subscription |
| stock_qty | INT NOT NULL DEFAULT 0 | CHECK ≥ 0 |
| reorder_level | INT NOT NULL DEFAULT 0 | Low stock threshold |
| status | ENUM('active','archived') NOT NULL DEFAULT 'active' | |
| version | INT NOT NULL DEFAULT 1 | Optimistic locking |
| created_at, updated_at, deleted_at | DATETIME(3) | |

Constraints: `UNIQUE(vendor_id, sku)`, `INDEX(vendor_id, status)`, `INDEX(vendor_id, category_id)`, `INDEX(vendor_id, type)`, `INDEX(vendor_id, name)`.

#### `stock_movements`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| product_id | CHAR(26) NOT NULL FK products.id | |
| type | ENUM('opening','sale','restock','adjustment','return','cancellation','damage') NOT NULL | |
| quantity_delta | INT NOT NULL | Signed; positive adds stock, negative removes |
| balance_after | INT NOT NULL | Stock after movement |
| reference_type | VARCHAR(40) NULL | e.g. `sale` |
| reference_id | CHAR(26) NULL | Sale ID etc. |
| note | VARCHAR(255) NULL | |
| created_by | CHAR(26) NULL FK users.id | |
| created_at | DATETIME(3) | |

Indexes: `INDEX(vendor_id, product_id, created_at)`, `INDEX(reference_type, reference_id)`.

#### `customers`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| name | VARCHAR(160) NOT NULL | |
| phone | VARCHAR(32) NULL | normalized E.164 when possible |
| email | VARCHAR(190) NULL | |
| tier | VARCHAR(40) NULL | e.g. `Regular Customer`, `VIP`, `Credit Customer` |
| credit_limit | DECIMAL(12,2) NULL | |
| notes | TEXT NULL | |
| created_at, updated_at, deleted_at | DATETIME(3) | |

Constraints: `UNIQUE(vendor_id, phone)` (allow multiple NULL), `INDEX(vendor_id, name)`. Derived fields (`open_balance`, `lifetime_spend`, `sales_count`, `last_sale_at`, `status`) are computed, not stored (or cached consistently; never source of truth).

#### `sales` (invoices)
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| customer_id | CHAR(26) NOT NULL FK customers.id | |
| invoice_number | VARCHAR(24) NOT NULL | `INV-2050` (no `#`; frontend may prefix) |
| document_status | ENUM('draft','issued','void') NOT NULL DEFAULT 'issued' | |
| payment_method | ENUM('transfer','cash','card','credit') NOT NULL DEFAULT 'cash' | Intended/primary method |
| currency | CHAR(3) NOT NULL DEFAULT 'USD' | Snapshot from vendor at creation |
| subtotal | DECIMAL(12,2) NOT NULL DEFAULT 0 | Sum of line totals before invoice-level adjustments |
| discount_total | DECIMAL(12,2) NOT NULL DEFAULT 0 | Invoice-level discount |
| tax_total | DECIMAL(12,2) NOT NULL DEFAULT 0 | Default 0 in v1 |
| total | DECIMAL(12,2) NOT NULL | subtotal - discount_total + tax_total |
| amount_paid | DECIMAL(12,2) NOT NULL DEFAULT 0 | Sum of verified payments |
| balance_due | DECIMAL(12,2) NOT NULL DEFAULT 0 | total - amount_paid |
| due_date | DATE NULL | Required for credit sales? Optional; overdue only when set |
| issued_at | DATETIME(3) NULL | Set when draft → issued |
| paid_at | DATETIME(3) NULL | When fully paid |
| voided_at | DATETIME(3) NULL | When cancelled/voided |
| notes | TEXT NULL | |
| source | ENUM('pos','voice','api','admin') DEFAULT 'api' | |
| created_by | CHAR(26) NULL FK users.id | |
| created_at, updated_at, deleted_at | DATETIME(3) | |

Constraints: `UNIQUE(vendor_id, invoice_number)`, `INDEX(vendor_id, document_status)`, `INDEX(vendor_id, issued_at)`, `INDEX(vendor_id, customer_id)`, `INDEX(vendor_id, due_date)`, `INDEX(vendor_id, payment_method)`.

**Derived sale `status`** (exposed by API and used by `filter[status]`):

1. `document_status = draft` → `draft`
2. `document_status = void` → `cancelled`
3. `amount_paid >= total` → `paid`
4. `amount_paid > 0` → `part_paid`
5. `due_date IS NOT NULL AND due_date < today` → `overdue`
6. otherwise → `pending`

#### `sale_items`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| sale_id | CHAR(26) NOT NULL FK sales.id ON DELETE CASCADE | |
| product_id | CHAR(26) NULL FK products.id ON DELETE SET NULL | |
| name | VARCHAR(140) NOT NULL | Snapshot |
| sku | VARCHAR(64) NULL | Snapshot |
| item_type | ENUM('product','service','subscription') NOT NULL | Snapshot |
| quantity | INT NOT NULL CHECK ≥ 1 | |
| unit_price | DECIMAL(12,2) NOT NULL | Snapshot/default from product |
| unit_cost | DECIMAL(12,2) NULL | Cost snapshot for COGS |
| discount | DECIMAL(12,2) NOT NULL DEFAULT 0 | Line discount |
| line_total | DECIMAL(12,2) NOT NULL | quantity * unit_price - discount |
| created_at | DATETIME(3) | |

Indexes: `INDEX(sale_id)`, `INDEX(product_id)`.

#### `payments`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| sale_id | CHAR(26) NOT NULL FK sales.id | |
| amount | DECIMAL(12,2) NOT NULL CHECK > 0 | |
| method | ENUM('transfer','cash','card','credit') NOT NULL | `credit` not allowed for actual payments except opening balance record? Use transfer/cash/card only for payment records; `credit` only on sales.payment_method. |
| status | ENUM('pending','verified','failed','voided','refunded') NOT NULL DEFAULT 'verified' | Pending does not reduce balance |
| reference | VARCHAR(120) NULL | Bank ref/card auth |
| paid_at | DATETIME(3) NOT NULL | |
| verified_at | DATETIME(3) NULL | |
| verified_by | CHAR(26) NULL FK users.id | |
| notes | VARCHAR(255) NULL | |
| created_by | CHAR(26) NULL FK users.id | |
| created_at, updated_at | DATETIME(3) | |

Indexes: `INDEX(sale_id, status)`, `INDEX(vendor_id, paid_at)`.

#### `expenses`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| payee | VARCHAR(160) NOT NULL | Supplier/vendor |
| category | VARCHAR(60) NOT NULL | Validated against `expense_categories` config/meta |
| amount | DECIMAL(12,2) NOT NULL CHECK > 0 | |
| status | ENUM('paid','unpaid') NOT NULL DEFAULT 'unpaid' | |
| due_date | DATE NULL | |
| paid_at | DATETIME(3) NULL | |
| notes | TEXT NULL | |
| attachment_id | CHAR(26) NULL FK attachments.id | |
| created_by | CHAR(26) NULL FK users.id | |
| created_at, updated_at, deleted_at | DATETIME(3) | |

Indexes: `INDEX(vendor_id, status)`, `INDEX(vendor_id, paid_at)`, `INDEX(vendor_id, category)`, `INDEX(vendor_id, due_date)`.

#### `notifications`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NULL FK vendors.id | null for platform-wide |
| user_id | CHAR(26) NULL FK users.id | recipient; null = all store users |
| type | VARCHAR(60) NOT NULL | e.g. `low_stock`, `out_of_stock`, `invoice_overdue`, `invoice_paid`, `broadcast`, `payout_update` |
| title | VARCHAR(160) NOT NULL | |
| body | TEXT NOT NULL | |
| data | JSON NULL | Deep-link payload, e.g. `{ "sale_id": "..." }` |
| action_url | VARCHAR(255) NULL | Optional frontend path |
| read_at | DATETIME(3) NULL | |
| created_at | DATETIME(3) | |

Indexes: `INDEX(user_id, read_at, created_at)`, `INDEX(vendor_id, created_at)`, `INDEX(type)`.

#### `subscription_plans`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| name | VARCHAR(120) NOT NULL UNIQUE | |
| slug | VARCHAR(120) NOT NULL UNIQUE | |
| monthly_price | DECIMAL(12,2) NOT NULL | |
| features | JSON NOT NULL | array of strings |
| is_active | TINYINT(1) NOT NULL DEFAULT 1 | |
| created_at, updated_at | DATETIME(3) | |

#### `plan_billings`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| plan_id | CHAR(26) NOT NULL FK subscription_plans.id | |
| period_start, period_end | DATE NOT NULL | |
| amount | DECIMAL(12,2) NOT NULL | |
| status | ENUM('paid','unpaid','overdue','void') NOT NULL DEFAULT 'unpaid' | |
| paid_at | DATETIME(3) NULL | |
| reference | VARCHAR(120) NULL | |
| created_at, updated_at | DATETIME(3) | |

Indexes: `INDEX(vendor_id, status)`, `INDEX(plan_id, period_start)`.

#### `platform_settings`
| Column | Type | Notes |
|---|---|---|
| key | VARCHAR(80) PK | |
| value | JSON NOT NULL | |
| updated_by | CHAR(26) NULL FK users.id | |
| updated_at | DATETIME(3) | |

Seed keys:
- `transaction_fee_percent`: `2.5`
- `min_withdrawal_amount`: `50.00`
- `default_currency`: `"USD"`
- `expense_categories`: `["Inventory Restock","Software & Cloud","Shipping & Logistics","Rent & Utilities","Other"]`
- `require_email_verification`: `false`
- `store_auto_approve`: `false`

#### `wallet_transactions` (append-only ledger)
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| type | ENUM('credit','debit','hold','release','payout') NOT NULL | |
| category | VARCHAR(40) NOT NULL | `sale`, `refund`, `fee`, `subscription`, `adjustment`, `withdrawal`, `payout` |
| amount | DECIMAL(14,2) NOT NULL CHECK > 0 | Always positive; sign from `type` |
| balance_after | DECIMAL(14,2) NOT NULL | Vendor wallet balance after entry |
| reference_type | VARCHAR(40) NULL | |
| reference_id | CHAR(26) NULL | |
| note | VARCHAR(255) NULL | |
| created_by | CHAR(26) NULL FK users.id | |
| created_at | DATETIME(3) | |

Indexes: `INDEX(vendor_id, created_at)`, `INDEX(vendor_id, type)`, `INDEX(category)`. **Never update or delete ledger rows**; corrections are new compensating entries.

Sign semantics:
- `credit`: increases `wallet_balance`
- `debit`: decreases `wallet_balance`
- `hold`: moves amount out of available balance into held balance (requires `vendors.held_balance` if implemented; v1 can treat as debit with category `hold` — document)
- `release`: reverses a hold
- `payout`: decreases balance when withdrawal is paid

#### `withdrawal_requests`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| vendor_id | CHAR(26) NOT NULL FK vendors.id | |
| amount | DECIMAL(14,2) NOT NULL CHECK > 0 | |
| status | ENUM('pending','approved','rejected','paid','cancelled') DEFAULT 'pending' | |
| destination | JSON NOT NULL | Bank details (store masked in responses) |
| requested_at | DATETIME(3) NOT NULL | |
| processed_at | DATETIME(3) NULL | |
| processed_by | CHAR(26) NULL FK users.id | |
| rejection_reason | VARCHAR(255) NULL | |
| created_at, updated_at | DATETIME(3) | |

Indexes: `INDEX(vendor_id, status)`, `INDEX(status, requested_at)`.

#### `support_tickets` & `support_messages`
- `support_tickets`: `id`, `vendor_id` NULL, `subject`, `category`, `priority` (`low`,`normal`,`high`,`urgent`), `status` (`open`,`pending`,`resolved`,`closed`), `opened_by`, `assigned_to` NULL, `last_reply_at` NULL, timestamps.
- `support_messages`: `id`, `ticket_id`, `sender_user_id`, `body`, `is_internal` BOOL DEFAULT 0, `created_at`.
- Indexes: tickets `(status, last_reply_at)`, `(vendor_id, status)`; messages `(ticket_id, created_at)`.

#### `platform_broadcasts`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| title | VARCHAR(160) NOT NULL | |
| body | TEXT NOT NULL | |
| audience | ENUM('all_vendors','paid_plans','pending_approval') NOT NULL | |
| status | ENUM('draft','queued','sent','failed') DEFAULT 'queued' | |
| recipients_count | INT NOT NULL DEFAULT 0 | |
| sent_by | CHAR(26) NOT NULL FK users.id | |
| sent_at | DATETIME(3) NULL | |
| created_at, updated_at | DATETIME(3) | |

#### `audit_logs`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| actor_user_id | CHAR(26) NULL FK users.id | |
| actor_role | VARCHAR(40) NULL | |
| vendor_id | CHAR(26) NULL FK vendors.id | |
| action | VARCHAR(80) NOT NULL | e.g. `sales.created`, `vendor.suspended`, `wallet.adjusted` |
| entity_type | VARCHAR(80) NOT NULL | e.g. `sale`, `product`, `vendor` |
| entity_id | CHAR(26) NULL | |
| before | JSON NULL | Redacted safe snapshot |
| after | JSON NULL | Redacted safe snapshot |
| ip_address | VARCHAR(45) NULL | |
| user_agent | VARCHAR(255) NULL | |
| request_id | VARCHAR(64) NULL | |
| created_at | DATETIME(3) | |

Indexes: `(vendor_id, created_at)`, `(actor_user_id, created_at)`, `(entity_type, entity_id)`, `(action, created_at)`.

#### `api_tokens`
| Column | Type | Notes |
|---|---|---|
| id | CHAR(26) PK | |
| user_id | CHAR(26) NOT NULL FK users.id ON DELETE CASCADE | |
| name | VARCHAR(80) NULL | Device/client label |
| type | ENUM('access','refresh') NOT NULL | |
| family_id | CHAR(26) NOT NULL | Refresh rotation family |
| token_hash | CHAR(64) NOT NULL UNIQUE | SHA-256 of token |
| abilities | JSON NULL | array of strings |
| expires_at | DATETIME(3) NOT NULL | |
| last_used_at | DATETIME(3) NULL | |
| revoked_at | DATETIME(3) NULL | |
| replaced_by | CHAR(26) NULL | |
| created_at | DATETIME(3) | |

#### `password_reset_tokens` / `email_verification_tokens`
- `id`, `user_id`, `token_hash` UNIQUE, `expires_at`, `used_at`, `created_at`. Tokens are single-use, expiry 60 min (reset) / 24 h (email verification).

#### `idempotency_keys`
- `id`, `user_id`, `key`, `method`, `path`, `request_hash` CHAR(64), `state` ENUM('in_progress','completed'), `response_status` INT NULL, `response_body` MEDIUMTEXT NULL, `response_headers` JSON NULL, `created_at`, `expires_at`; `UNIQUE(user_id, key)`, `INDEX(expires_at)`.

#### `attachments`
- `id`, `vendor_id` NULL, `owner_type` VARCHAR(60) NULL, `owner_id` CHAR(26) NULL, `disk`, `path`, `original_name`, `mime_type`, `size_bytes`, `uploaded_by`, `created_at`.

### 6.3 Invoice numbering

- Format per vendor: `INV-{seq}` where `{seq}` increments per vendor (best: `invoice_sequences` table `vendor_id PK, next_number INT`).
- Allocation must be race-safe: inside sale-creation transaction:
  - `SELECT next_number FROM invoice_sequences WHERE vendor_id = ? FOR UPDATE` (insert row if missing with `INSERT ... ON DUPLICATE KEY` pattern or equivalent), increment, update.
- Never compute `MAX(invoice_number)+1` without locking.
- `#` is a display prefix only; API stores/returns `INV-2050`. Frontend should add `#` when rendering.

### 6.4 Stock invariants

- Products with `type != product` or `stock_tracked = false` never track stock; stock adjustments return `422 STOCK_NOT_TRACKED`.
- Stock can never go negative (`CHECK stock_qty >= 0` + transactional check).
- Creating an **issued** sale deducts stock for tracked product items:
  - Lock product row (`SELECT ... FOR UPDATE`); verify `stock_qty >= quantity`; decrement; insert `sale` movement with negative delta and `balance_after`.
  - If any line fails, roll back the entire sale (409 `INSUFFICIENT_STOCK` with `meta` listing product/available/requested).
- Draft sales do not affect stock.
- Voiding/cancelling an issued sale restores stock via `cancellation` movements (only once; guard with `voided_at`).
- Manual adjustment: `POST /products/{id}/stock-adjustments` creates movement and updates product in one transaction; negative adjustment below zero → 409.

### 6.5 Money & totals invariants

- All monetary math server-side using integer minor units or `bcmath`; persist `DECIMAL(12,2)`.
- `line_total = round(unit_price * quantity - discount, 2)`
- `subtotal = sum(line_total)`
- `total = subtotal - discount_total + tax_total`
- `amount_paid = sum(verified payments for sale)` (pending/failed/voided excluded)
- `balance_due = total - amount_paid` (never negative)
- Payments cannot exceed `balance_due` (`422 PAYMENT_EXCEEDS_BALANCE`).
- `amount_paid >= total` → fully paid; set `paid_at` first time reached; clear if refunded/voided as appropriate.
- Default `discount`/`discount_total` = `0.00`; reject negative values.

### 6.6 State transitions

**Sale (`document_status` + derived status)**
- `draft` → `issued` (via PATCH `/sales/{id}` with `save_as: issue` or separate issue action) — only allowed transition that triggers stock allocation.
- `draft` → deleted (DELETE) allowed.
- `issued` → `void` via `POST /sales/{id}/cancel` (rules below).
- Issued sale line items/customer/pricing are **not editable** via PATCH (`409 SALE_NOT_EDITABLE`); only `due_date` and `notes` can be updated on issued sales? (Define: PATCH issued allows only `due_date`, `notes`; reject other fields with 409).
- Payment state transitions (derived automatically): pending → part_paid → paid; any → overdue if unpaid and due_date passed (computed; no stored state to migrate).
- Cancel rules:
  - Draft → cancelled/deleted, no stock effect.
  - Issued with `amount_paid == 0` → `document_status = void`, restore stock, mark open pending payments void, success.
  - Issued with `amount_paid > 0` → require `POST /sales/{id}/refund` or body `confirm_refund: true` + finance permission; record negative/refund payment entries, restore stock, set void. Otherwise `409 REFUND_REQUIRED`.

**Payment (`status`)**
- `pending` → `verified` (reduces balance), `pending` → `failed`/`voided` (no balance effect)
- `verified` → `refunded` (via refund flow; increases balance/refund ledger)

**Expense (`status`)**
- `unpaid` ↔ `paid`; paid sets `paid_at` (default now); unpaid clears `paid_at`? Keep `paid_at` when mark-paid; mark-unpaid sets null.

**Vendor (`status`)**
- `pending` → `active` (approve) or `rejected` (reject)
- `active` ↔ `suspended` (suspend/reactivate)
- `rejected` → `active` (approve allowed)
- illegal transitions → `409 INVALID_STATE_TRANSITION`

**Withdrawal (`status`)**
- `pending` → `approved` or `rejected`
- `approved` → `paid` or `rejected`
- `pending` → `cancelled` (vendor)
- Paid withdrawal creates a debit `payout` wallet transaction atomically.

**Plan**
- Soft-deactivate `is_active=false` if referenced; hard delete only when no billings/vendors reference it (`409`).

---

## 7. Endpoint Reference (v1)

All paths below are relative to `/api/v1`. All vendor endpoints require `Authorization: Bearer <token>` with role `vendor_owner` unless noted. All admin endpoints require the listed admin role/ability. Every endpoint returns the standard envelope and error format.

### 7.1 Conventions for endpoint tables

- **Filters**: allowed values for `filter[...]` (all support operators valid for their type; equality default).
- **Sort**: allowed `sort` fields (default marked with ★).
- **Search**: searchable fields.
- **Include**: allowed `include` values.
- Response `data` shape links to Section 7.19 resource contracts.

---

### 7.2 System & metadata

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness: `{ "status": "ok", "time": "..." }` (also expose `/healthz` outside `/api/v1` if framework convention) |
| `GET` | `/api/v1/health` | Public | Readiness: checks DB connection, returns version/build/status; `503` if DB down |
| `GET` | `/api/v1/meta/options` | Auth | Enum values and tenant config for UI: product types, item statuses, sale statuses, payment methods, payment statuses, expense categories, vendor tiers, plan audiences, timezones, permissions of current user |
| `GET` | `/api/v1/openapi.json` | Public (or admin in prod) | OpenAPI 3.1 document |
| `GET` | `/api/docs` | Public (configurable) | Human API docs UI (Scalar/Swagger UI if allowed) |

`GET /meta/options` example response data:

```json
{
  "product_types": ["product", "service", "subscription"],
  "sale_statuses": ["draft", "pending", "part_paid", "paid", "overdue", "cancelled"],
  "payment_methods": [
    { "value": "transfer", "label": "Bank Transfer" },
    { "value": "cash", "label": "Cash" },
    { "value": "card", "label": "POS / Card" },
    { "value": "credit", "label": "Owed / Credit" }
  ],
  "payment_statuses": ["paid", "part_payment", "debt"],
  "expense_categories": ["Inventory Restock", "Software & Cloud", "Shipping & Logistics", "Rent & Utilities", "Other"],
  "vendor_tiers": ["Regular Customer", "VIP Customer", "Credit Customer", "New Customer"],
  "permissions": ["store:read", "products:write"]
}
```

---

### 7.3 Authentication

#### `POST /auth/register`
- **Auth:** public · **Rate limit:** 5/hour/IP
- **Body:**
  - `full_name` string 2..120 required
  - `store_name` string 2..160 required
  - `whatsapp` string 7..32 required
  - `email` email 3..190 required, unique
  - `password` string 8..128 required
  - `timezone` IANA timezone optional (default `UTC`)
- **Behavior:** create `vendors` row status `pending`/`active` per `store_auto_approve` setting; create `users` row role `vendor_owner`; hash password; allocate vendor code `VND-{seq}`; create access + refresh tokens; return `201`.
- **Errors:** `422 VALIDATION_ERROR`, `409 DUPLICATE_RESOURCE` (email), `429`.

#### `POST /auth/login`
- **Auth:** public · **Rate limit:** 10/min/IP + lockout after 5 failures/15 min per email
- **Body:** `email`, `password`, `remember` boolean optional (extends refresh TTL to 30d vs 7d).
- **Returns:** `200` with `{ user, store, abilities, tokens: { access_token, refresh_token, token_type: "Bearer", expires_in: 3600, refresh_expires_in: 2592000 } }`
- **Errors:** `401 INVALID_CREDENTIALS`, `423 ACCOUNT_LOCKED`, `403 STORE_SUSPENDED`.

#### `POST /auth/refresh`
- **Auth:** public (body `refresh_token`, string required)
- **Behavior:** validate refresh token hash, rotation: revoke old, issue new access+refresh same family. Reused revoked token → revoke family + `401 TOKEN_REVOKED`.
- **Returns:** new token pair.

#### `POST /auth/logout`
- **Auth:** bearer; revokes current access token (and optionally body `refresh_token`).
- **Returns:** `204`.

#### `POST /auth/logout-all`
- **Auth:** bearer; revokes all user's tokens.
- **Returns:** `204`.

#### `GET /auth/me`
- **Auth:** bearer · returns `user`, `store` (null for admins), `abilities`.

#### `PATCH /auth/me`
- **Auth:** bearer · body: `name`, `phone`, `timezone`, optional `email` (if changed: reset `email_verified_at`, send verification), `current_password` required when changing email/password.
- **Returns:** updated user resource.

#### `POST /auth/change-password`
- **Auth:** bearer · body: `current_password`, `new_password` (8..128). Revokes all other tokens optionally (`revoke_other_sessions` default true).
- **Returns:** `204`.

#### `POST /auth/forgot-password`
- **Auth:** public · body `email` · always returns `202` generic message (no account enumeration); sends reset link/token if user exists (rate-limited).

#### `POST /auth/reset-password`
- **Auth:** public · body `email`, `token`, `password` (8..128) · validates single-use token, updates hash, revokes all sessions.
- **Returns:** `200` generic success; invalid/expired token → `422 VALIDATION_ERROR`.

#### `POST /auth/verify-email`
- **Auth:** public · body `user_id`+`token` or `token` · marks verified, returns `200`.

#### `POST /auth/resend-verification`
- **Auth:** bearer or public email · returns `202`.

#### `GET /auth/sessions`
- **Auth:** bearer · lists active tokens/sessions (`id`, `name`, `type`, `abilities`, `last_used_at`, `expires_at`, `created_at`), paginated.

#### `DELETE /auth/sessions/{id}`
- **Auth:** bearer · revokes own session/token; `204` or `404`.

---

### 7.4 Vendor store & dashboard

#### `GET /store`
- **Auth:** vendor_owner · returns store profile + subscription plan summary + settings (wallet balance, currency, timezone, invoice prefix, etc.), including `status`, `kyc_status`.

#### `PATCH /store`
- **Auth:** vendor_owner · allowed fields: `name`, `slug` (unique, validated), `owner_name`, `phone`, `address`, `timezone`, `currency` (only if no sales/payments exist, otherwise `409`), `settings` (whitelisted keys).
- **Returns:** updated store resource.

#### `GET /store/dashboard`
- **Auth:** vendor_owner · query: optional `date` (`YYYY-MM-DD`, default today in store timezone) or `period` preset (`today`,`yesterday`,`this_week`,`this_month`).
- **Returns:** `cash_collected`, `profit`, `sales_count`, `paid_sales_count`, `ar_outstanding`, `ap_outstanding`, `low_stock_count`, `out_of_stock_count`, `availability_percent`, `collection_rate_percent`, `recent_sales` (latest 5 compact summaries), `alerts` (stock/overdue).
- Example:

```json
{
  "data": {
    "period": { "from": "2026-12-21", "to": "2026-12-21", "timezone": "UTC" },
    "cash_collected": "45000.00",
    "profit": "18450.00",
    "sales_count": 2,
    "paid_sales_count": 2,
    "ar_outstanding": "2588.00",
    "ap_outstanding": "0.00",
    "low_stock_count": 1,
    "out_of_stock_count": 1,
    "availability_percent": "83.33",
    "collection_rate_percent": "78.00",
    "recent_sales": [],
    "alerts": { "low_stock": [], "out_of_stock": [], "overdue_invoices": [] }
  },
  "meta": { "request_id": "..." }
}
```

#### `GET /store/alerts`
- **Auth:** vendor_owner · query: `type` in `low_stock,out_of_stock,invoice_overdue`; returns compact alert list (non-paginated or paginated per endpoint policy: use standard list pagination with `per_page` max 100).

#### Vendor wallet (optional/future UI, but needed for withdrawal requests)
| Method | Path | Description |
|---|---|---|
| `GET` | `/wallet` | Vendor wallet summary: `available_balance`, `held_balance` (if implemented), `currency`, recent transactions count; include `pending_withdrawals_total` |
| `GET` | `/wallet/transactions` | Paginated ledger for own vendor; filters `type`, `category`, `created_at` range, `amount` range; sort `-created_at`, `amount`; search note/reference |
| `POST` | `/wallet/withdrawals` | Request withdrawal: `amount` (≥ `min_withdrawal_amount`, ≤ available balance), `destination` object; idempotent; creates `pending` withdrawal + optional `hold`; returns `201` |
| `GET` | `/wallet/withdrawals` | Own withdrawal requests, filters `status`, date; sort `-requested_at` |
| `POST` | `/wallet/withdrawals/{id}/cancel` | Cancel own `pending` withdrawal |

---

### 7.5 Vendor categories

| Method | Path | Description |
|---|---|---|
| `GET` | `/categories` | List categories. **Filters:** `name` (`contains` only), `created_at` range, `has_products` bool. **Sort:** `position`★, `name`, `-created_at`, `product_count`. **Search:** `name`, `slug`. **Include:** none. **Fields:** id,name,slug,position,product_count,created_at,updated_at. |
| `POST` | `/categories` | Create category: `{ "name": "Electronics", "position": 0 }`. Unique name/slug per vendor; 201. |
| `GET` | `/categories/{id}` | Get category + `product_count`. |
| `PATCH` | `/categories/{id}` | Update `name`, `position`. |
| `DELETE` | `/categories/{id}` | Soft/no-op hard delete: set attached products' `category_id = NULL` transactionally; `204`. |
| `POST` | `/categories/reorder` | Body `{ "ids": ["...","..."] }` reorder positions (optional convenience). |

---

### 7.6 Products & inventory

#### `GET /products`
- **Filters:** `type` (`product,service,subscription`), `category_id`, `status` (`active,archived`), `stock_status` (`in_stock,low_stock,out_of_stock,not_tracked`), `sell_price` range, `cost_price` range, `stock_qty` range, `reorder_level` range, `created_at` range, `updated_at` range.
- **Sort:** `name`★, `-created_at`, `sell_price`, `-sell_price`, `stock_qty`, `-stock_qty`, `updated_at`.
- **Search:** `name`, `sku`, `description`, category `name`.
- **Include:** `category`.
- **Fields:** `id,name,sku,type,description,category_id,category,cost_price,sell_price,margin_percent,unit,stock_tracked,stock_qty,reorder_level,stock_status,status,created_at,updated_at`.

#### `GET /products/{id}`
- **Include:** `category`; returns full product resource.

#### `POST /products`
- **Body:**
  - `name` string 1..140 required
  - `sku` string 1..64 required (unique per vendor; uppercase normalized)
  - `type` enum `product|service|subscription` required (default `product`)
  - `category_id` ULID nullable (must belong to vendor; if not → `422`)
  - `sell_price` money required ≥ 0
  - `cost_price` money nullable ≥ 0
  - `stock_tracked` boolean default `(type === "product")`
  - `stock_qty` integer ≥ 0 default 0 (only allowed for `product` + `stock_tracked`; for service/subscription must be omitted/0)
  - `reorder_level` integer ≥ 0 default 0
  - `unit` string max 24 nullable (e.g. `hr`, `pkg`, `mo`)
  - `description` string max 2000 nullable
  - `status` enum `active|archived` default `active`
- **Behavior:** validate; create product; if initial `stock_qty > 0` create `opening` stock movement; wrap in transaction; `201` + `Location`.
- **Errors:** `409 DUPLICATE_RESOURCE` (SKU), `422 VALIDATION_ERROR`.

#### `PATCH /products/{id}`
- **Auth:** vendor_owner · partial update of `name`, `sku`, `type` (only if no sales reference it unless unchanged), `category_id`, `sell_price`, `cost_price`, `reorder_level`, `unit`, `description`, `status`, `stock_tracked` (changing to true requires stock setup). **`stock_qty` is rejected** (`422`; use stock-adjustments).
- **Optimistic lock:** if `If-Match` supplied (product `version` ETag), mismatch → `412`.
- **Returns:** updated product.

#### `DELETE /products/{id}`
- Archives product (`status=archived`, `deleted_at` now); does not remove historical sale items; `204`.

#### `POST /products/{id}/stock-adjustments`
- **Body:** `{ "type": "restock|adjustment|return|damage|correction", "quantity_delta": 10, "note": "optional", "reference": "optional" }`
- `quantity_delta` non-zero signed integer; positive adds, negative removes; resulting `stock_qty < 0` → `409 INSUFFICIENT_STOCK` with details `{ product_id, available, requested }`.
- Non-tracked product → `422 STOCK_NOT_TRACKED`.
- Creates `stock_movements` row; returns `{ data: { product: <product>, movement: <movement> } }` (`200` or `201` for movement; use `201` with `Location` to product? Use `200` since product updated and movement created; document response).
- Requires `Idempotency-Key`? Optional; support if provided.

#### `GET /products/{id}/stock-movements`
- **Filters:** `type`, `created_at` range, `quantity_delta` range.
- **Sort:** `-created_at`★, `created_at`, `quantity_delta`.
- **Search:** `note`, `reference_type`.
- **Include:** none; returns movement resources with `product_id`.

#### `GET /inventory/summary`
- Returns inventory valuation and counts: `total_items`, `active_items`, `products_count`, `services_count`, `subscriptions_count`, `low_stock_count`, `out_of_stock_count`, `total_stock_units`, `total_cost_value`, `total_retail_value`, `average_margin_percent`, `availability_percent`.

---

### 7.7 Customers

#### `GET /customers`
- **Filters:** `balance_status` (`settled,open_ar,overdue`), `has_balance` boolean, `tier` (comma/in), `created_at` range, `last_sale_at` range.
- **Sort:** `name`★, `-created_at`, `phone`, `open_balance`, `-open_balance`, `lifetime_spend`, `-lifetime_spend`, `last_sale_at`.
- **Search:** `name`, `phone`, `email`, `notes`.
- **Include:** none.
- **Fields:** `id,name,phone,email,tier,notes,credit_limit,open_balance,overdue_balance,lifetime_spend,sales_count,last_sale_at,balance_status,created_at,updated_at`.
- **with_summary=true:** `meta.summary = { total_receivables, overdue_receivables, customers_with_balance, customers_count }`.

#### `POST /customers`
- **Body:** `name` required 1..160; `phone` optional 7..32 (normalize; unique per vendor); `email` optional; `tier` optional; `credit_limit` money optional; `notes` optional.
- `201`; duplicate phone → `409 DUPLICATE_RESOURCE`.

#### `GET /customers/{id}`
- Returns customer with computed fields; optional `include=sales`? Use `/customers/{id}/sales` endpoint instead (avoid heavy includes).

#### `PATCH /customers/{id}` · updates allowed fields; `DELETE /customers/{id}` soft-deletes; if `open_balance > 0` → `409 CUSTOMER_HAS_OPEN_BALANCE`.

#### `GET /customers/{id}/statement`
- **Query:** `from`, `to` (`YYYY-MM-DD`), `format=json|csv` (default json), optional `include_details` boolean.
- **Response data:** `{ customer, period: {from,to}, opening_balance, closing_balance, total_invoiced, total_paid, entries: [{ date, type: "sale|payment", reference, description, debit, credit, balance_after, sale_id, payment_id }] }`
- Ordered by date ascending + id tiebreaker; `entries` paginated if > 1000 (use standard pagination on entries; document `per_page` max 500).

#### `GET /customers/{id}/sales`
- Same query contract as `/sales` with `customer_id` pre-filtered to this customer (reject body/query conflicting `filter[customer_id]`? allow only matching; ignore/validate).

---

### 7.8 Sales, invoices & payments

#### `GET /sales`
- **Filters:**
  - `status` (`draft,pending,part_paid,paid,overdue,cancelled`)
  - `payment_method` (`transfer,cash,card,credit`)
  - `customer_id` ULID
  - `has_balance` boolean
  - `issued_at` range, `due_date` range, `created_at` range, `paid_at` range
  - `total` range, `balance_due` range
  - `source` (`pos,voice,api,admin`)
- **Sort:** `-issued_at`★, `issued_at`, `-created_at`, `invoice_number`, `total`, `-total`, `balance_due`, `-balance_due`, `due_date`.
- **Search:** `invoice_number`, customer `name`/`phone`, sale item `name`/`sku`.
- **Include:** `customer`, `items`, `items.product`, `payments`.
- **Fields:** see Sale resource (7.19).
- **Cursor mode:** supported (default sort requires issued_at/id).
- **with_summary=true:** `meta.summary = { total, subtotal, discount_total, amount_paid, balance_due, count, paid_total, pending_total, overdue_total }`.

#### `POST /sales` — create sale / invoice
- **Auth:** vendor_owner · **Idempotency-Key required.**
- **Body:**
  ```json
  {
    "customer_id": "01J...",
    "save_as": "issue",
    "payment_method": "transfer",
    "payment_status": "part",
    "amount_paid": "200.00",
    "payment_reference": null,
    "discount_total": "0.00",
    "due_date": "2027-01-05",
    "notes": null,
    "source": "pos",
    "items": [
      { "product_id": "01J...", "quantity": 2, "unit_price": "289.00", "discount": "0.00" },
      { "product_id": "01J...", "quantity": 1 }
    ]
  }
  ```
  - `save_as`: `issue` (default) or `draft`. For `draft`: `payment_status`/`amount_paid` must be omitted/zero; no stock deduction; no payment record; response status `draft`.
  - `payment_method`: required when `save_as=issue`; `credit` forces balance owed; for `credit`, `payment_status` must be `debt`/`part` as appropriate.
  - `payment_status`: `paid` (default), `part`, `debt`. For `paid`: `amount_paid` must be omitted or equal total after calculation (server sets to total); for `part`: require `amount_paid` > 0 and < total; for `debt`: `amount_paid` = 0 (or omit).
  - `due_date`: required for `credit` / debt? Require for `payment_status=debt` and `payment_method=credit`; optional otherwise; must be ≥ today (unless draft? reject past due date on create? Allow past due only if `issue`? Better: must be ≥ today for new credit sale; overdue is for existing debt as time passes).
  - `items`: 1..100 entries; each `product_id` required and must belong to vendor & be active; `quantity` int 1..100000; `unit_price` optional money ≥ 0 (default product `sell_price`); `discount` optional money ≥ 0 and ≤ unit_price*quantity; duplicate product_ids allowed? Merge duplicates or reject duplicate product_id (`422`). **Reject duplicate product_id** for clarity.
  - `discount_total`: optional money ≥ 0 ≤ computed subtotal; if omitted 0.
  - `notes`: max 2000.
- **Server behavior (single DB transaction):**
  1. Validate payload, customer/vendor scope, products/stock.
  2. Compute line totals, subtotal, total, balance.
  3. Allocate invoice number (lock sequence).
  4. If `issue`: lock products and decrement stock for tracked product lines; insert stock movements.
  5. Insert sale + sale_items (snapshot name, sku, type, unit_price, unit_cost).
  6. If `issue` and amount_paid > 0: create payment row status `verified` (method transfer/cash/card; reject credit as payment) and set amount_paid/paid_at.
  7. Create low-stock/out-of-stock notifications if thresholds crossed (optional in same tx/outbox).
  8. Write audit log `sales.created`.
  9. Return `201` with sale resource (include customer/items/payments by default? Define response includes `customer`, `items`, `payments` for create convenience) + `Location`.
- **Errors:** `422 VALIDATION_ERROR`, `409 INSUFFICIENT_STOCK` (meta product details), `409 DUPLICATE_RESOURCE`, `422 PAYMENT_EXCEEDS_BALANCE`, `409 IDEMPOTENCY_KEY_REUSED`.
- **Example success (201):**
  ```json
  {
    "data": {
      "id": "01JFB...",
      "invoice_number": "INV-2051",
      "status": "part_paid",
      "document_status": "issued",
      "customer_id": "01J...",
      "customer": { "id": "01J...", "name": "Acme Studio", "phone": "+15550192" },
      "payment_method": "cash",
      "currency": "USD",
      "subtotal": "578.00",
      "discount_total": "0.00",
      "tax_total": "0.00",
      "total": "578.00",
      "amount_paid": "200.00",
      "balance_due": "378.00",
      "due_date": "2027-01-20",
      "issued_at": "2026-12-21T19:00:00Z",
      "paid_at": null,
      "items": [
        {
          "id": "01J...",
          "product_id": "01J...",
          "name": "Wireless POS Terminal",
          "sku": "SKU-1042",
          "item_type": "product",
          "quantity": 2,
          "unit_price": "289.00",
          "unit_cost": "180.00",
          "discount": "0.00",
          "line_total": "578.00"
        }
      ],
      "payments": [
        { "id": "01J...", "amount": "200.00", "method": "cash", "status": "verified", "paid_at": "2026-12-21T19:00:00Z" }
      ],
      "created_at": "2026-12-21T19:00:00Z",
      "updated_at": "2026-12-21T19:00:00Z"
    },
    "meta": { "request_id": "..." }
  }
  ```

#### `GET /sales/{id}`
- **Include:** `customer`, `items`, `items.product`, `payments`.
- Returns sale resource; outside tenant → `404`.

#### `PATCH /sales/{id}`
- **Draft only:** editable fields: `customer_id`, `items` (full replacement), `discount_total`, `due_date`, `notes`, `payment_method`; recompute totals; `save_as: "issue"` transitions draft → issued (stock deduction + validate payment fields in body like create).
- **Issued sale:** only `due_date`, `notes` allowed; any other field → `409 SALE_NOT_EDITABLE`.
- `cancelled/void` → `409 INVALID_STATE_TRANSITION`.

#### `DELETE /sales/{id}`
- Draft only → delete (or void) and `204`; issued → `409 INVALID_STATE_TRANSITION` (use cancel).

#### `POST /sales/{id}/cancel`
- **Body:** `{ "reason": "string optional", "confirm_refund": false }`
- Rules in Section 6.6. Restores stock once, marks pending payments void; paid → `409 REFUND_REQUIRED` unless `confirm_refund=true` + role permission (`admin_finance`/`super_admin` or vendor policy) then records refund payments/ledger.
- **Returns:** `200` with updated sale.

#### `POST /sales/{id}/payments` — record payment
- **Idempotency-Key required.**
- **Body:** `{ "amount": "378.00", "method": "transfer|cash|card", "reference": "TX-123", "paid_at": "2026-12-21T20:00:00Z", "notes": null, "verify": true }`
  - `amount` > 0 and ≤ `balance_due` (`422 PAYMENT_EXCEEDS_BALANCE`).
  - `verify` default true; if false, payment status `pending` and sale `amount_paid` unchanged until verified.
  - Reject `method=credit` (`422`; credit is not a payment).
  - `paid_at` default now; cannot be future beyond 5 minutes.
- **Transaction:** lock sale row; recompute; insert payment; if verified increment `sales.amount_paid`; update `balance_due`, `paid_at` when fully paid; audit `payments.created`; return `201` with payment + updated sale summary (`data: { payment, sale }`).
- **Errors:** `404`, `409 INVALID_STATE_TRANSITION` (draft/void), `422 PAYMENT_EXCEEDS_BALANCE`, `422 VALIDATION_ERROR`.

#### `POST /payments/{id}/verify`
- Verifies a `pending` payment; transaction locks payment + sale; updates amount_paid/balance/paid_at; `200` payment + sale. `409 INVALID_STATE_TRANSITION` if not pending.

#### `POST /payments/{id}/void`
- Voids pending (or reverses verified? verified requires refund flow) payment; `200`. Verified → `409 REFUND_REQUIRED` unless refund endpoint.

#### `POST /sales/{id}/refund`
- **Auth:** vendor_owner or admin_finance/super_admin.
- **Body:** `{ "amount": "100.00", "method": "transfer|cash|card", "reference": "optional", "reason": "optional" }`; records negative payment/refund entry, updates amount_paid and status; cannot exceed amount_paid; `200` sale.
- (If not needed for UI MVP, implement schema + stub with 501? No — implement because cancel rules reference it.)

#### `GET /sales/{id}/receipt`
- Returns receipt payload matching frontend receipt dialog:
  ```json
  {
    "data": {
      "receipt_reference": "PND-2026-2051",
      "invoice_number": "INV-2051",
      "status": "paid",
      "issued_at": "...",
      "customer": { "id": "...", "name": "Acme Studio", "phone": "+15550192" },
      "items": [ { "name": "Wireless POS Terminal", "quantity": 2, "unit_price": "289.00", "line_total": "578.00", "subtotal": "578.00" } ],
      "subtotal": "578.00",
      "discount_total": "0.00",
      "amount_paid": "578.00",
      "balance_due": "0.00",
      "total": "578.00",
      "currency": "USD",
      "whatsapp_text": "receipt formatted for WhatsApp",
      "whatsapp_url": "https://wa.me/15550192?text=..."
    }
  }
  ```
- Optional `GET /sales/{id}/receipt.pdf` (if PDF lib available; otherwise omit and document).

#### `POST /sales/{id}/send-receipt`
- **Body:** `{ "channel": "whatsapp|email", "to": "optional override", "message": "optional custom message" }`; queues notification/outbox; returns `202` with `{ queued: true }`; audit log.

---

### 7.9 Expenses & bills

#### `GET /expenses`
- **Filters:** `status` (`paid,unpaid`), `category` (string/in), `payee` (contains), `amount` range, `paid_at` range, `due_date` range, `created_at` range, `is_overdue` boolean (unpaid + due_date < today).
- **Sort:** `-created_at`★, `created_at`, `amount`, `-amount`, `due_date`, `paid_at`, `payee`.
- **Search:** `payee`, `category`, `notes`.
- **Cursor mode:** supported.
- **with_summary=true:** `meta.summary = { total_amount, paid_amount, unpaid_amount, overdue_amount, count }`.

#### `POST /expenses`
- **Body:** `payee` required 1..160; `category` required (validated against option list); `amount` money > 0; `status` enum `paid|unpaid` default `unpaid`; `due_date` date nullable (required if unpaid? optional); `paid_at` nullable (default now if status paid); `notes` nullable; `attachment_id` nullable (must belong to vendor).
- `201`; if `status=paid` and no `paid_at`, set now. Audit `expenses.created`.

#### `GET /expenses/{id}` · `PATCH /expenses/{id}` (allowed fields + status transitions) · `DELETE /expenses/{id}` (soft delete; `204`).

#### `POST /expenses/{id}/mark-paid`
- **Body:** `{ "paid_at": "2026-12-21T20:00:00Z", "notes": "optional" }`; only `unpaid` → `paid`; sets `paid_at`; `200`. Already paid → `409 INVALID_STATE_TRANSITION`.

#### `POST /expenses/{id}/mark-unpaid`
- `paid` → `unpaid`, clear `paid_at`; `200`.

---

### 7.10 Notifications

| Method | Path | Description |
|---|---|---|
| `GET` | `/notifications` | List current user's notifications. **Filters:** `is_read` bool, `type`, `created_at` range. **Sort:** `-created_at`★. **Search:** title/body. Standard pagination + cursor. Returns unread_count in `meta.unread_count`. |
| `POST` | `/notifications/{id}/read` | Mark one as read; `200` notification. |
| `POST` | `/notifications/read-all` | Mark all read; `200` with `{ updated: n }`. |
| `GET` | `/notifications/unread-count` | `{ unread_count: n }`. |

---

### 7.11 Vendor reports

All reports accept `period` preset (`today|yesterday|this_week|last_week|this_month|last_month|this_quarter|this_year|custom`) OR `from` + `to` (`YYYY-MM-DD`, inclusive, max 2 years). Defaults `this_month` in store timezone. `compare=previous_period` adds previous-period values and deltas. `format=json|csv` (CSV only for tabular endpoints; `Accept: text/csv` also allowed; CSV max 50,000 rows).

| Method | Path | Description |
|---|---|---|
| `GET` | `/reports/overview` | KPI summary: `income`, `expenses`, `net_profit`, `margin_percent`, `paid_sales_count`, `average_sale_value`, `ar_outstanding`, `ap_outstanding`, `top_revenue_sources` (top 5 products by revenue), `expenses_by_category`, optional `comparison` block. |
| `GET` | `/reports/sales` | Sales over time. Filters: `group_by=day|week|month` (default day), `customer_id`, `product_id`, `status`; returns buckets `{ bucket_start, bucket_end, gross_sales, discounts, net_sales, sales_count, average_order_value, cost_of_goods, gross_profit }`. Paginated buckets if range > 366. |
| `GET` | `/reports/profit-loss` | Revenue, discounts, COGS, gross_profit, operating_expenses (grouped by expense category), net_profit, margin_percent; comparison optional. |
| `GET` | `/reports/inventory` | Inventory valuation (cost/retail), stock unit counts, low/out lists, margin, movement summary in period. |
| `GET` | `/reports/expenses` | Expenses grouped by category/day/month with totals; filters category, status. |
| `GET` | `/reports/customers` | Top customers by revenue, receivables aging buckets (`current`, `1_30`, `31_60`, `61_90`, `90_plus`), total AR. |
| `GET` | `/reports/cash-flow` | Inflows (sales payments) and outflows (expenses paid) grouped by period. |

Reports must use store timezone for date boundaries and should be cached (Redis/file) keyed by `vendor_id + endpoint + normalized query + data_version` for 60–300s; invalidate or bump data_version on writes.

---

### 7.12 Admin dashboard & vendors

#### `GET /admin/dashboard/summary`
- **Auth:** any admin role (`admin_operations`, `admin_finance`, `super_admin`).
- Returns: `vendors: { total, active, pending, suspended, rejected }`, `platform_gmv`, `platform_revenue`, `invoices_today`, `active_subscriptions`, `open_tickets`, `recent_vendors` (latest 5).

#### `GET /admin/vendors`
- **Auth:** admin_operations/admin_finance/super_admin (`admin:vendors:read`).
- **Filters:** `status`, `kyc_status`, `subscription_plan_id`, `created_at` range, `gmv` range, `wallet_balance` range, `items_count` range.
- **Sort:** `-created_at`★, `name`, `created_at`, `gmv`, `-gmv`, `wallet_balance`, `-wallet_balance`, `items_count`, `status`.
- **Search:** `name`, `code`, `owner_name`, `email`, `phone`.
- **Include:** `plan`, `owner` (masked), `subscription` (plan summary).
- **Fields:** see Vendor admin resource 7.19.
- **with_summary=true:** aggregate counts per status and total GMV/wallet.

#### `GET /admin/vendors/{id}`
- Returns full vendor detail with computed `gmv`, `items_count`, `sales_count`, `customers_count`, `open_ar`, `wallet_balance`, `plan`, `owner { id,name,email,phone }`; optional include.

#### `PATCH /admin/vendors/{id}`
- Admin-editable limited fields: `subscription_plan_id`, `kyc_status`, `settings`; **not `status`** (use actions). `200`; audit log.

#### Vendor lifecycle actions

| Method | Path | Body | Allowed from | Result |
|---|---|---|---|---|
| `POST` | `/admin/vendors/{id}/approve` | `{ "note": "optional" }` | pending, rejected | active |
| `POST` | `/admin/vendors/{id}/reject` | `{ "reason": "required string" }` | pending | rejected |
| `POST` | `/admin/vendors/{id}/suspend` | `{ "reason": "required string" }` | active | suspended |
| `POST` | `/admin/vendors/{id}/reactivate` | `{ "reason": "optional" }` | suspended | active |

All require `admin:vendors:manage` (admin_operations or super_admin); all write audit log and optional notification to vendor.

#### Vendor subresources (admin)
| Method | Path | Description |
|---|---|---|
| `GET` | `/admin/vendors/{id}/categories` | Read-only view of a vendor's categories with product counts; supports standard list query params. |
| `GET` | `/admin/vendors/{id}/ledger` | That vendor's wallet transactions; same query contract as `/admin/ledger`. |
| `GET` | `/admin/vendors/{id}/subscription` | Current plan + billing history (paginated). |

---

### 7.13 Admin categories (read-only)

#### `GET /admin/categories`
- **Auth:** admin_operations/admin_finance/super_admin (`admin:categories:read`).
- **Purpose:** read-only aggregated view of vendor-managed categories for the admin UI, grouped by normalized category name across vendors.
- **Query:**
  - `view=aggregate` (default): returns grouped rows `[{ name, slug, vendors_count, products_count, updated_at }]`.
  - `view=raw`: returns per-vendor category records with `id, vendor_id, vendor{name}, name, slug, position, products_count, created_at`; supports `filter[vendor_id]`.
- **Filters:** `vendor_id` (raw view only), `name` contains, `created_at` range.
- **Sort:** `name`★, `vendors_count`, `products_count`, `-updated_at`.
- **Search:** category `name`/`slug`, vendor name (raw/aggregate).
- **Mutations:** none — return `405` for POST/PATCH/DELETE (do not implement admin category writes).

---

### 7.14 Admin finance: wallets, ledger, withdrawals, settings

#### `GET /admin/finance/wallets`
- **Auth:** admin_finance/super_admin (`admin:finance:read`).
- Returns per-vendor wallet overview: `vendor_id`, `vendor_name`, `wallet_balance`, `held_balance` (if implemented), `pending_withdrawals_total`, `currency`.
- **Filters:** `vendor_id`, `wallet_balance` range; **Sort:** `wallet_balance`★ desc, `vendor_name`; **Search:** vendor name/code; paginated.

#### `GET /admin/ledger` (alias: `GET /admin/finance/transactions`)
- **Filters:** `vendor_id`, `type` (`credit,debit,hold,release,payout`), `category`, `amount` range, `created_at` range, `reference_type`, `reference_id`.
- **Sort:** `-created_at`★, `amount`, `-amount`, `balance_after`.
- **Search:** `note`, `reference_id`, vendor `name`/`code`, `category`.
- **Include:** `vendor` (compact id/name/code).
- **Cursor mode:** supported.
- **with_summary=true:** `meta.summary = { total_credits, total_debits, count }` filtered.

#### `POST /admin/vendors/{id}/wallet-adjustments`
- **Auth:** admin_finance/super_admin (`admin:finance:manage`) · **Idempotency-Key required.**
- **Body:** `{ "type": "credit|debit|hold|release", "amount": "100.00", "note": "Reason/reference required", "reference": "optional" }`
  - `amount` > 0; `note` required 3..255; `reference` optional.
  - `debit`/`hold` cannot make `wallet_balance` negative unless `force=true` and actor is `super_admin`; otherwise `409 INSUFFICIENT_WALLET_BALANCE`.
  - Transaction: lock vendor row (`FOR UPDATE`), compute new balance, insert `wallet_transactions` with `balance_after`, update `vendors.wallet_balance`; audit log `wallet.adjusted` with before/after.
- **Returns:** `201` with `{ transaction, vendor: { id, wallet_balance } }`; `Location` to ledger entry.
- **Errors:** `422`, `409 INSUFFICIENT_WALLET_BALANCE`, `409 IDEMPOTENCY_KEY_REUSED`.

#### `GET /admin/withdrawals`
- **Filters:** `status` (`pending,approved,rejected,paid,cancelled`), `vendor_id`, `requested_at` range, `processed_at` range, `amount` range.
- **Sort:** `-requested_at`★, `amount`, `status`.
- **Search:** vendor name/code, `reference`; **Include:** `vendor` (compact).
- Returns withdrawal resource with masked destination (e.g., `****1234`).

#### Withdrawal actions (admin)

| Method | Path | Body | Allowed from | Effect |
|---|---|---|---|---|
| `POST` | `/admin/withdrawals/{id}/approve` | `{ "note": "optional" }` | pending | approved; audit; notify vendor |
| `POST` | `/admin/withdrawals/{id}/reject` | `{ "reason": "required" }` | pending, approved | rejected; release hold if used; audit |
| `POST` | `/admin/withdrawals/{id}/mark-paid` | `{ "reference": "required bank ref", "paid_at": "optional" }` | approved | paid; create debit `payout` ledger transaction atomically; audit |

All require `admin:finance:manage`.

#### `GET /admin/settings`
- **Auth:** admin_finance/super_admin (`admin:settings:read`).
- Returns platform settings: `transaction_fee_percent`, `min_withdrawal_amount`, `default_currency`, `expense_categories`, `require_email_verification`, `store_auto_approve`, `updated_at`.

#### `PATCH /admin/settings`
- **Auth:** admin_finance/super_admin (`admin:settings:manage`).
- Body partial object of known keys; validate: fee 0..100 (2 decimals), min withdrawal ≥ 0, currency 3-char ISO, expense_categories array of unique non-empty strings max 30. Reject unknown keys. Update atomically; audit log with before/after; return full settings `200`.

---

### 7.15 Admin subscription plans & billing

#### `GET /admin/plans`
- **Auth:** admin roles read; returns list (paginated but typically small): `id, name, slug, monthly_price, features, is_active, active_vendors_count, created_at, updated_at`.
- **Filters:** `is_active`, `monthly_price` range; **Sort:** `monthly_price`★, `name`, `-created_at`; **Search:** name/features.

#### `POST /admin/plans`
- **Auth:** admin_finance/super_admin (`admin:plans:manage`).
- **Body:** `name` 1..120 unique, `monthly_price` money ≥ 0, `features` array of strings (max 30, each max 120), `is_active` bool default true. `201`.

#### `GET /admin/plans/{id}` · `PATCH /admin/plans/{id}` (partial; if price changes affects future billings only) · `DELETE /admin/plans/{id}` (deactivate if referenced; hard delete only if no vendors/billings → else `409`).

#### `GET /admin/plan-billings`
- **Filters:** `vendor_id`, `plan_id`, `status` (`paid,unpaid,overdue,void`), `period_start` range, `period_end` range.
- **Sort:** `-period_start`★, `amount`, `status`.
- **Search:** vendor name/code, plan name, reference.
- **Include:** `vendor` (compact), `plan`.
- Returns billing resources.

---

### 7.16 Admin financial statements & reports

#### `GET /admin/reports/statements`
- **Auth:** admin roles (`admin:reports:read`).
- **Query:**
  - `type` required: `profit_loss | manufacturing_cogs | balance_sheet | cash_flow`
  - `vendor_id` optional (omit for consolidated platform; include for single vendor)
  - `period` / `from`+`to` as reports
  - `compare=previous_period` optional
  - `format=json|csv` (csv flatten sections into rows)
- **Response `data` shape:**
  ```json
  {
    "type": "profit_loss",
    "entity": { "scope": "vendor|consolidated", "vendor_id": null, "name": "Platform Consolidated" },
    "period": { "from": "2026-12-01", "to": "2026-12-31", "timezone": "UTC" },
    "sections": [
      {
        "key": "revenue",
        "title": "Revenue",
        "line_items": [
          { "key": "product_sales", "label": "Product Sales", "amount": "29120.00", "previous_amount": "26400.00", "delta_percent": "10.30" }
        ],
        "total": "29120.00"
      }
    ],
    "totals": { "net_profit": "...", "margin_percent": "..." }
  }
  ```
- Statement line definitions:
  - `profit_loss`: Revenue (product/service/subscription sales net of discounts), COGS (from sale_items.unit_cost), Gross Profit, Operating Expenses by category, Net Profit, Margin %.
  - `manufacturing_cogs`: Cost of goods sold, inventory purchases/restocks (if tracked), inventory opening/closing valuation, gross margin.
  - `balance_sheet`: Assets (cash/net platform receivables, inventory valuation), Liabilities (vendor wallet balances/payables, AP expenses), Equity (retained earnings/net profit).
  - `cash_flow`: Operating inflows (verified payments), operating outflows (expenses paid, fees), financing/payouts (withdrawals paid), net cash change.

#### `GET /admin/reports/overview`
- Platform-level KPIs: GMV, platform revenue/fees, active vendors, total AR/AP, sales/expense totals, charts by period.

---

### 7.17 Admin support & broadcasts

#### Vendor support (optional in vendor UI but supports admin tickets)
| Method | Path | Description |
|---|---|---|
| `GET` | `/support/tickets` | Vendor owner: own tickets; filters status/priority/category, sort `-last_reply_at`; paginated. |
| `POST` | `/support/tickets` | Create ticket: `subject`, `category`, `priority`, `message`; 201 with ticket + first message. |
| `GET` | `/support/tickets/{id}` | Own ticket with messages (internal messages excluded). |
| `POST` | `/support/tickets/{id}/messages` | Add message; 201. |

#### Admin tickets
| Method | Path | Description |
|---|---|---|
| `GET` | `/admin/tickets` | Filters `status`, `priority`, `category`, `vendor_id`, `assigned_to`, `last_reply_at` range, `created_at` range. Sort `-last_reply_at`★, `-created_at`, `priority`, `status`. Search subject, body/messages, vendor name/code, ticket id. Include `vendor` (compact), `message_count`; paginated. |
| `GET` | `/admin/tickets/{id}` | Ticket details + messages (include internal if actor admin; flagged `is_internal`). |
| `POST` | `/admin/tickets/{id}/messages` | Body `{ "body": "...", "is_internal": false }`; adds message, updates `last_reply_at` and optionally status `pending`; 201. |
| `PATCH` | `/admin/tickets/{id}` | Update `status`, `priority`, `assigned_to`; state transitions validated; `200`. |

#### Broadcasts
| Method | Path | Description |
|---|---|---|
| `GET` | `/admin/broadcasts` | List broadcasts; filters `audience`, `status`, `sent_at` range; sort `-created_at`★; search title/body; paginated. |
| `POST` | `/admin/broadcasts` | Body `{ "title": "...", "body": "...", "audience": "all_vendors|paid_plans|pending_approval", "send_at": null }`; validates; creates queued broadcast; resolves recipients (vendor owners) and queues notifications (async if queue exists, otherwise transactional insert); returns `202` with `{ id, status: "queued", recipients_count }` (or `201` if synchronous; prefer `202` with `Location`). |
| `GET` | `/admin/broadcasts/{id}` | Broadcast details + delivery counts (`queued`, `sent`, `failed`). |

Requires `admin:support:manage` / `admin:broadcasts:manage` (admin_operations, admin_finance, super_admin).

---

### 7.18 Super admin: staff & audit logs

#### `GET /admin/staff`
- **Auth:** `super_admin` only (`super:staff:manage`).
- **Filters:** `role` (`admin_operations,admin_finance,super_admin`), `status`, `created_at` range.
- **Sort:** `name`★, `-created_at`, `role`, `last_login_at`.
- **Search:** `name`, `email`.
- Returns admin user resources (`id`, `name`, `email`, `role`, `status`, `last_login_at`, `created_at`).

#### `POST /admin/staff`
- **Body:** `name` 2..120, `email` valid unique, `role` enum `admin_operations|admin_finance|super_admin`, optional `send_invite` default true.
- Creates admin user (`vendor_id = null`, status active or pending invite), generates invite/reset token, queues invite email. `201`.
- Guards: email unique (`409`), cannot create `super_admin` unless actor is super_admin (already enforced).

#### `PATCH /admin/staff/{id}`
- Update `name`, `role`, `status`. Guards:
  - Cannot demote/disable the last active `super_admin` (`409 INVALID_STATE_TRANSITION` or `422`).
  - Cannot disable/demote self (`409`).
- Revoke sessions when disabled/role changed; audit log `staff.updated`.

#### `DELETE /admin/staff/{id}`
- Soft-delete/disable staff; cannot delete self or last super_admin; revokes tokens; `204`.

#### `GET /admin/audit-logs`
- **Auth:** `super_admin` (`super:audit:read`).
- **Filters:** `actor_user_id`, `actor_role`, `vendor_id`, `action`, `entity_type`, `entity_id`, `created_at` range, `ip_address`.
- **Sort:** `-created_at`★, `created_at`, `action`.
- **Search:** `action`, `entity_type`, `entity_id`, `request_id`, `ip_address`.
- **Cursor mode:** supported.
- **Include:** `actor` (compact id/name/email/role).
- Read-only; no mutations.

---

### 7.19 Resource contracts

#### Product
```json
{
  "id": "01J...",
  "vendor_id": "01J...",
  "name": "Wireless POS Terminal",
  "sku": "SKU-1042",
  "type": "product",
  "description": null,
  "category_id": "01J...",
  "category": { "id": "01J...", "name": "Electronics" },
  "cost_price": "180.00",
  "sell_price": "289.00",
  "margin_percent": "37.72",
  "unit": null,
  "stock_tracked": true,
  "stock_qty": 4,
  "reorder_level": 10,
  "stock_status": "low_stock",
  "status": "active",
  "created_at": "2026-12-21T10:00:00Z",
  "updated_at": "2026-12-21T10:00:00Z"
}
```
`stock_status`: `out_of_stock` if tracked & qty ≤ 0; `low_stock` if tracked & qty ≤ reorder_level; `in_stock` if tracked; `not_tracked` otherwise.

#### Category
`{ id, vendor_id, name, slug, position, product_count, created_at, updated_at }`

#### Stock movement
`{ id, product_id, type, quantity_delta, balance_after, reference_type, reference_id, note, created_by, created_at }`

#### Customer
```json
{
  "id": "01J...",
  "name": "Acme Studio",
  "phone": "+15550192",
  "email": null,
  "tier": "Regular Customer",
  "credit_limit": null,
  "notes": null,
  "open_balance": "2008.00",
  "overdue_balance": "2008.00",
  "lifetime_spend": "6420.00",
  "sales_count": 5,
  "last_sale_at": "2026-12-21T19:00:00Z",
  "balance_status": "overdue",
  "created_at": "2026-11-01T10:00:00Z",
  "updated_at": "2026-12-21T19:00:00Z"
}
```
`balance_status`: `settled` if open_balance = 0; `overdue` if overdue_balance > 0; else `open_ar`.

#### Sale
Fields: `id, invoice_number, status, document_status, customer_id, customer (when included), payment_method, currency, subtotal, discount_total, tax_total, total, amount_paid, balance_due, due_date, issued_at, paid_at, voided_at, notes, source, items, payments, created_at, updated_at`. (See example in 7.8.)

#### Payment
`{ id, sale_id, amount, method, status, reference, paid_at, verified_at, verified_by, notes, created_at, updated_at }`

#### Expense
`{ id, payee, category, amount, status, due_date, paid_at, is_overdue, notes, attachment, created_by, created_at, updated_at }`

#### Vendor (admin)
`{ id, code, name, slug, owner_name, owner, email, phone, address, currency, timezone, status, kyc_status, wallet_balance, subscription_plan_id, plan, plan_renews_at, gmv, items_count, sales_count, customers_count, open_ar, created_at, updated_at }`

#### Wallet transaction
`{ id, vendor_id, vendor (compact when included), type, category, amount, balance_after, reference_type, reference_id, note, created_by, created_at }`

#### Withdrawal
`{ id, vendor_id, vendor (compact), amount, status, destination, requested_at, processed_at, processed_by, rejection_reason, created_at, updated_at }`

#### Plan
`{ id, name, slug, monthly_price, features, is_active, active_vendors_count, created_at, updated_at }`

#### Support ticket
`{ id, vendor_id, vendor (compact), subject, category, priority, status, opened_by, assigned_to, message_count, last_reply_at, created_at, updated_at, messages (when included) }`

#### Staff admin user
`{ id, name, email, role, status, last_login_at, created_at, updated_at }`

#### Audit log
`{ id, actor_user_id, actor (compact), actor_role, vendor_id, action, entity_type, entity_id, before, after, ip_address, user_agent, request_id, created_at }`

---

## 8. Implementation Architecture for the Custom Framework

### 8.1 Suggested layer structure (adapt names to framework conventions)

```
app/
  Api/
    V1/
      Controllers/
      Requests/            # validation/DTO mapping
      Resources/           # response transformers
      Routes.php           # or routes/api_v1.php
    Middleware/
      RequestIdMiddleware.php
      JsonNegotiationMiddleware.php
      AuthTokenMiddleware.php
      RoleAbilityMiddleware.php
      StoreStatusMiddleware.php
      RateLimitMiddleware.php
      IdempotencyMiddleware.php
      AuditContextMiddleware.php
    Support/
      ApiResponse.php
      ProblemDetails.php
      ApiException.php
      ValidationException.php
      QueryParameters.php
      QueryValidator.php
      QueryBuilder.php         # safe filter/sort/search builder
      Paginator.php
      CursorPaginator.php
      FieldsetFilter.php
      Resource.php
      IdempotencyStore.php
  Domain/
    Auth/...
    Approval/...
    Sales/SaleService.php
    Sales/InvoiceNumberGenerator.php
    Inventory/StockService.php
    Finance/LedgerService.php
    Customers/CustomerBalanceService.php
    Reports/ReportService.php
    Audit/AuditLogger.php
  Policies/
    ProductPolicy.php
    SalePolicy.php
    VendorPolicy.php
    AdminPolicy.php
  Models/ or Repositories/
database/
  migrations/
  seeders/
routes/
  api.php
tests/
  Api/
```

If the framework uses different folders (e.g., `Modules/`, `App/Http/`), keep the same layering and class responsibilities.

### 8.2 API kernel / middleware order

Register middleware in this exact order (outside → inside):

1. **Request ID** — read/validate or generate ULID; attach to context; add to response.
2. **Security headers** — `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Strict-Transport-Security` in HTTPS.
3. **CORS** — allow configured origins; methods `GET,POST,PATCH,PUT,DELETE,OPTIONS`; headers `Authorization,Content-Type,Idempotency-Key,X-Request-ID,If-Match`; expose `X-Request-ID,Location,RateLimit-*`; handle preflight `204`; never `*` with credentials.
4. **JSON/Accept negotiation** — parse JSON body safely (`json_decode` with depth 64, `JSON_THROW_ON_ERROR`); reject malformed with `400`; enforce content type on writes (`415`); Accept check (`406`).
5. **Rate limiting** — route groups; return `429` with headers.
6. **Authentication** — resolve Bearer token hash → active non-revoked non-expired token → user; attach `AuthContext` (user, role, abilities, vendor_id). Public routes skip.
7. **Store guard** — for vendor routes, ensure store exists and not suspended/rejected.
8. **Authorization** — role/ability + resource policy in controller/service.
9. **Idempotency** — for required mutations; hash body, reserve key, replay/in-flight handling.
10. **Validation** — validate body/query into DTO; `422` with field errors.
11. **Controller → Service → Resource**.
12. **Exception handler** — catch `ApiException`/`ValidationException`/framework exceptions, map to Problem Details; log unexpected with request_id; never expose traces.
13. **Response** — JSON envelope; add headers.

### 8.3 Core support components to implement

| Component | Responsibility |
|---|---|
| `ApiResponse` | Success envelope builders (`item`, `collection`, `created`, `accepted`, `noContent`) |
| `ProblemDetails` | Error response factory with code/title/status/detail/errors/meta |
| `ApiException` | Base typed exception carrying code/http status/details/headers |
| `RequestContext` | Request ID, user, role, abilities, vendor scope, IP, user agent |
| `Validator` | Rule-based validation (required, string, email, enum, uuid/ulid, int, min, max, money, date, exists-in-vendor, array, nested items); returns field errors |
| `QueryParameters` | Immutable parsed query object |
| `QueryConfig` | Per-endpoint allowlists: filters, sorts, search columns, includes, fields, defaults, cursor capability, max per page |
| `QueryValidator` | Rejects unknown params/operators/fields with `INVALID_QUERY_PARAMETER` |
| `QueryBuilder` | Builds SQL WHERE/ORDER/LIMIT using allowlists + bound params; supports LIKE escaping, IN list, NULL checks, date conversions, computed-field expressions |
| `Paginator` | Page + cursor pagination; builds meta/links; HMAC cursor sign/verify |
| `Resource` | Base transformer (`toArray`, fieldset filtering, include loading, conditional fields) |
| `IdempotencyStore` | DB-backed reserve/complete/replay |
| `RateLimiter` | DB/Redis/file-backed fixed/sliding window token buckets |
| `AuditLogger` | Writes `audit_logs` with actor/vendor/action/entity/before/after/request_id |
| `TransactionManager` | Wrap service operations; rollback on exceptions |
| `Clock` | Testable UTC time provider; store timezone helper |

### 8.4 Query engine implementation algorithm

1. Controller declares `QueryConfig` for endpoint (filters, sorts, search, includes, fields, default sort, max per page).
2. `QueryParameters::fromRequest()` parses only allowed top-level keys: `page`, `per_page`, `cursor`, `sort`, `search`, `include`, `fields`, `filter`, `with_summary`; unknown → `422`.
3. `QueryValidator` normalizes and validates:
   - `per_page` int 1..min(max,100)
   - `page` int ≥1 when no cursor
   - `sort` fields in allowlist, max 5, parse sign; map to SQL expressions
   - `filter` keys/operators computed from allowlists; validate types; convert money strings to cents/decimals, dates to UTC bounds
   - `search` length 2..120; split terms; cap 5
   - `include` whitelist; max depth 2
   - `fields[resource]` whitelist per resource
4. Build base query with tenant scope (`WHERE vendor_id = :auth_vendor_id`) applied first; admin scopes per policy.
5. Apply filter predicates with bound parameters; convert date-only boundaries using store timezone to UTC (`[start, end)` half-open).
6. Apply search predicates (FTS `MATCH` support set or escaped `LIKE` fallback).
7. Apply deterministic `ORDER BY` with whitelisted columns/expressions and tiebreaker ID.
8. Page mode: run `COUNT(*)` on filtered query (cache count if expensive); fetch `LIMIT/OFFSET`.
   Cursor mode: apply cursor predicate on sort tuple; fetch `LIMIT + 1`; no COUNT; build next/prev cursors.
9. Eager-load includes with separate `WHERE id IN (...)` queries; attach to resources. Avoid duplicates.
10. Transform each row with Resource; apply fieldset filtering.
11. Build envelope `meta`/`links`; optional `with_summary` aggregates.
12. Return.

**Security rule:** SQL identifiers come only from static allowlist maps (e.g., `'created_at' => 'p.created_at'`), never from raw query strings.

### 8.5 Example: framework-agnostic controller shape

```php
final class SalesController
{
    public function __construct(
        private SaleService $sales,
        private QueryEngine $query,
        private RequestContext $ctx
    ) {}

    public function index(Request $request): Response
    {
        $query = $this->query->for(SaleQueryConfig::class, $request->query(), $this->ctx);
        $result = $this->sales->paginate($query, $this->ctx->vendorId());
        return ApiResponse::collection($result, SaleResource::class);
    }

    public function store(Request $request, IdempotencyContext $idem): Response
    {
        $dto = CreateSaleRequest::validate($request->json(), $this->ctx);
        $sale = $this->sales->create($dto, $this->ctx); // transaction inside service
        $idem->complete(201, $sale);
        return ApiResponse::created(SaleResource::withRelations($sale), "/api/v1/sales/{$sale->id}");
    }
}
```

### 8.6 SaleService create transaction (pseudo-code)

```
BEGIN TRANSACTION
  customer = CustomerRepo.findForVendor(customerId, vendorId) or throw 422
  products = ProductRepo.lockForVendor(productIds, vendorId)
  validate active/type/quantity/prices/discounts; reject duplicate product ids
  for each line: if tracked product -> ensure stock >= qty (collect failures)
  compute subtotal/discount/total
  allocate invoice_number with FOR UPDATE on invoice_sequences(vendor_id)
  if issue:
    for each tracked line: update stock_qty = stock_qty - qty; insert stock_movements(type='sale', delta=-qty, balance_after)
  insert sales row
  insert sale_items snapshots
  if issue and amount_paid > 0: insert payments(status='verified'); update sales.amount_paid/paid_at
  if low/out stock thresholds crossed: insert notifications (vendor owner)
  insert audit_logs
COMMIT
return SaleRepo.findWithRelations(saleId)
```

Use `SELECT ... FOR UPDATE` in a consistent lock order (sort product IDs before locking) to avoid deadlocks. Retry deadlocks up to 3 times.

### 8.7 Payments / balance update transaction

```
BEGIN
  sale = SELECT * FROM sales WHERE id=? AND vendor_id=? FOR UPDATE
  if sale.document_status != 'issued' -> 409
  balance = sale.total - sale.amount_paid
  if amount > balance -> 422 PAYMENT_EXCEEDS_BALANCE
  insert payment (status verified if verify else pending)
  if verify:
    sale.amount_paid += amount
    sale.balance_due = total - amount_paid
    if balance_due == 0: sale.paid_at = now
    update sales
  audit payments.created
COMMIT
```

### 8.8 Report computation

- Compute from source tables (`sales`, `sale_items`, `payments`, `expenses`, `products`, `stock_movements`) within period in store timezone; convert range to UTC half-open interval.
- COGS uses `sale_items.unit_cost * quantity` snapshots for issued sales in period (not current product cost).
- Expenses use `status='paid'` and `paid_at` within period for P&L/cash flow; AP uses `status='unpaid'` and `due_date`.
- AR/overdue derived from issued sales with `balance_due > 0`; overdue when `due_date < today`.
- Rounding: compute in minor units and round half-up at presentation boundary; document rounding for percentages.
- Cache report responses with a version key; invalidate on vendor write events or use 60–300s TTL.

### 8.9 Framework integration requirements

- **Routes:** register `/api/v1` route group with middleware pipeline; 404/405 JSON handlers for `/api/*`; do not redirect to HTML.
- **DI:** bind services/repositories/interfaces; controllers resolved from container.
- **Config:** `config/api.php` (or framework equivalent) for token TTLs, rate limits, upload limits, defaults, CORS origins, expense categories, feature flags. Secrets from env (`.env` not committed).
- **Migrations & seeders:** idempotent seeders for platform settings, plans, demo vendor/store matching frontend sample data (Northstar Studio LLC, etc.) for local development.
- **CLI jobs:** `sales:mark-overdue` (optional if computed; still useful for notifications), `subscriptions:bill`, `broadcasts:process`, `notifications:dispatch`, `tokens:purge`, `idempotency:purge`.

---

## 9. Security Requirements

1. **SQL injection:** PDO prepared statements everywhere; whitelist identifiers; never concatenate user input.
2. **Mass assignment:** explicit DTO/field allowlist; reject unknown fields.
3. **Tenant isolation/IDOR:** always filter by authenticated vendor; return 404 for cross-tenant IDs; policy checks in addition to query scoping.
4. **Auth hardening:** hashed opaque tokens; short access TTL; rotating refresh tokens; revoke on password/role change; login throttling/lockout; constant-time hash verification; password reset token single-use/expiry; no account enumeration on forgot-password/register if security policy prefers generic errors (register must return validation for duplicate email per UX; keep `409`).
5. **CORS/CSRF:** explicit allowed origins; if cookie auth added, CSRF token + SameSite cookies; no wildcard origins with credentials.
6. **Headers/TLS:** force HTTPS in production; HSTS; nosniff; no server version banners.
7. **Input limits:** body size, query length, max array items, max nesting depth; validate file MIME by content and store outside webroot with random names.
8. **Output safety:** JSON encoding with `JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES`; never output raw exception messages; escape HTML in any CSV cells starting with `= + - @` to prevent CSV formula injection.
9. **Sensitive data:** never log passwords/tokens/full bank details; mask destination accounts in responses (`****1234`); redact audit before/after for secrets; hash tokens at rest.
10. **Rate limiting & abuse:** Section 3.9; return 429 with Retry-After.
11. **Idempotency & replay:** required mutations use idempotency keys; webhook/payment references validated.
12. **File uploads:** only if attachments implemented; allowlist types, size limits, virus/malware scanning hook, store metadata in attachments.
13. **Audit:** all mutations of sales/payments/products/stock/settings/vendors/staff/wallet/withdrawals/plans/broadcasts write immutable audit logs.
14. **Dependency hygiene:** use framework/existing libraries only; no new framework; keep PHP and dependencies patched.
15. **Error handling:** uniform Problem Details; no stack traces in prod; log correlation via request_id.

---

## 10. Performance, Caching & Observability

### 10.1 Database & query performance

- Add indexes for every foreign key, tenant column, filter/sort column listed in Section 7.
- Composite indexes: e.g. `sales (vendor_id, issued_at, id)`, `sales (vendor_id, customer_id, issued_at)`, `products (vendor_id, status, stock_qty)`, `wallet_transactions (vendor_id, created_at, id)`, `notifications (user_id, read_at, created_at)`.
- Avoid N+1: use includes/eager loading; batch `IN (...)` queries.
- Pagination: always `LIMIT`; prefer cursor for large logs; guard deep offsets.
- Use `EXPLAIN` on main list/report queries in tests/staging; add indexes where queries scan.
- Reports: consider summary/cached aggregates; never load all rows into PHP for totals.
- Use transactions around multi-write domain operations; keep them short; lock rows in deterministic order.

### 10.2 Caching

- Default `Cache-Control: no-store, private` on authenticated responses.
- Optional ETag/`If-None-Match` for expensive GETs (reports, dashboard) keyed by data version.
- Report/dashboard caching in Redis/file (if available) with TTL 60–300s; invalidate on writes.
- Do not cache authorization decisions forever; cache permission map per request only.

### 10.3 Logging & observability

- Structured JSON logs with `timestamp`, `level`, `message`, `request_id`, `method`, `path`, `status`, `duration_ms`, `user_id`, `vendor_id`, `role`; exclude sensitive fields.
- Record slow queries (> 200ms configurable) with sanitized SQL.
- Metrics counters/histograms per route/status/latency; health endpoint checks DB and queue.
- Audit logs are separate from application logs and immutable.

### 10.4 OpenAPI & documentation

- Maintain `openapi.yaml`/`openapi.json` (OpenAPI 3.1) covering all endpoints, schemas, query params, auth (`bearerAuth`), error responses, examples.
- Serve at `GET /api/v1/openapi.json` and docs UI at `/api/docs` (configurable/protected in production).
- `CHANGELOG-API.md` for version/deprecation notes.
- Include copy-paste cURL examples for key flows in docs.

---

## 11. Testing & Acceptance Criteria

### 11.1 Test layers

1. **Unit tests:** validators, money math, status derivation, query parser/validator, cursor sign/verify, policy checks, service methods with repository doubles.
2. **Integration/DB tests:** migrations, constraints, transactions, stock deduction, invoice sequence concurrency, idempotency replay, balance updates, ledger append-only, soft deletes.
3. **HTTP/API contract tests:** each endpoint success + auth + validation + 403/404 tenant isolation + pagination/filter/sort/search/includes/fieldsets + error envelope + headers (`X-Request-ID`, `Location`, rate limit).
4. **Security tests:** SQL injection attempts in filters/sort/search, cross-tenant ID access, mass-assignment unknown fields, token revocation/refresh reuse, rate limit 429, oversized payload, malformed JSON.
5. **Concurrency tests:** two simultaneous sales for last stock unit (one succeeds, one 409); simultaneous invoice number allocation (unique contiguous); idempotent replay; concurrent payments cannot exceed total.
6. **Regression tests:** HTML pages unaffected; API docs reachable; health checks.

### 11.2 Mandatory test matrix (minimum)

- Auth: register/login/me/refresh/logout/forgot/reset; wrong password lockout; revoked token 401.
- Tenant isolation: vendor A cannot GET/PATCH/DELETE vendor B product/customer/sale/expense → 404; cannot pass vendor_id field → 422.
- Query engine: page + cursor pagination; multi-sort with tiebreaker; every operator; search multi-term; include depth limit; fieldset invalid field; unknown query param 422.
- Products: create duplicate SKU 409; stock adjustment negative below zero 409; initial stock movement; service stock adjustment 422.
- Sales: create draft (no stock change), issue (stock deducted), paid/part/debt statuses; payment exceeding balance 422; cancel issued restores stock; cancel paid requires refund; receipt payload matches sale; WhatsApp URL built correctly.
- Expenses: mark-paid/unpaid; overdue filter; summary totals.
- Admin: vendor approve/suspend/reactivate state rules; wallet adjustment debit insufficient balance 409; ledger append-only; withdrawal approve→paid creates payout entry; plan CRUD guard; statements shapes; broadcasts audience recipient count; staff last-super-admin guard; audit logs written for mutations.
- Idempotency: same key replay returns same response with `Idempotent-Replayed: true`; different payload → 409; concurrent duplicate → 409 in progress (or replay once completed).
- Rate limit: repeated login attempts eventually 429/423 with `Retry-After`.

### 11.3 Acceptance criteria

- All endpoints in Section 7 implemented and documented in OpenAPI.
- All tests pass; no PHP notices/warnings; strict types.
- No cross-tenant data leakage; no raw SQL interpolation.
- Seeders create demo data matching frontend sample (Northstar Studio LLC, Bluewire Cafe, Acme Studio, Brightline Co., Nova Retail, Wireless POS Terminal, Ergonomic Aluminum Stand, Thermal Receipt Paper, Cloud Architecture Consulting, UX & Accessibility Audit, Managed Hosting Retainer, plans/settings/tickets/broadcasts/ledger samples).
- Frontend can be wired without changing API contracts: list endpoints support search/filter/sort/pagination; new-sale flow maps directly to `POST /sales`; receipt view maps to `GET /sales/{id}/receipt`; dashboard/admin homes map to summary endpoints.

---

## 12. Phased Implementation Plan

Implement in this order. Do not skip tests/docs; each phase must leave the app runnable.

### Phase 0 — Discovery
- Inspect framework, entry point, routing, middleware, DB, auth, config, CLI, tests.
- Write `API_IMPLEMENTATION_NOTES.md` mapping each capability to framework classes/files.
- Decide exact namespaces/folders and migration path.

### Phase 1 — API Foundation
- Route group `/api/v1`, JSON error handler, Problem Details, Request ID, CORS, security headers, body parsing/limits, health endpoints, `GET /meta/options`.
- Core `ApiResponse`, `ApiException`, `Validator`, `RequestContext`.
- OpenAPI skeleton + docs route.

### Phase 2 — Database & Core Models
- Implement migrations for all Section 6 tables + indexes + FKs + check constraints.
- Seeders: platform settings, subscription plans, demo data matching frontend.
- Base repositories/query helpers; ULID generator; clock/timezone helper; audit logger.

### Phase 3 — Auth & Tenancy
- Token tables/service, password hashing, register/login/refresh/logout/me/password reset/verify email/sessions.
- Middleware: auth token, store guard, role/ability, policies.
- Rate limiting/lockout for auth; tests for auth + tenant isolation.

### Phase 4 — Query Engine & Resource Layer
- Implement `QueryParameters`, `QueryConfig`, `QueryValidator`, `QueryBuilder`, page/cursor paginators, include loader, fieldset filter, resource base.
- Unit tests for filters, operators, sort, search escaping, pagination, cursor integrity.

### Phase 5 — Vendor Modules
1. Store profile + dashboard + alerts
2. Categories CRUD
3. Products + stock adjustments + movements + inventory summary
4. Customers + statement + customer sales
5. Sales + sale items + payments + receipt + cancel/refund/send-receipt
6. Expenses + mark-paid/unpaid
7. Notifications
8. Reports (overview/sales/P&L/inventory/expenses/customers/cash-flow)
9. Vendor wallet/withdrawals (if implementing optional section)
- Tests + OpenAPI examples per module; idempotency for sales/payments.

### Phase 6 — Admin Modules
1. Admin dashboard summary
2. Vendors list/detail/actions + vendor subresources
3. Admin categories read-only (aggregate/raw)
4. Finance wallets/ledger/wallet adjustments/withdrawals; settings
5. Plans + plan billings
6. Reports/statements
7. Support tickets + broadcasts
8. Super admin staff + audit logs
- Audit logging on every mutation; tests.

### Phase 7 — Hardening
- Rate limits, idempotency persistence/cleanup job, CORS config, security headers, upload limits.
- Performance: indexes/EXPLAIN, eager loading, report caching, slow query logging.
- Security review checklist (Section 9).
- CLI jobs: bill subscriptions, process broadcasts, purge tokens/idempotency, mark overdue notifications.

### Phase 8 — Docs, Seeding & Frontend Alignment
- Finalize OpenAPI 3.1, examples, `CHANGELOG-API.md`, `API_IMPLEMENTATION_NOTES.md`.
- Verify seed data matches frontend sample data; provide frontend integration notes (base URL, auth token storage, endpoint mapping per page).
- Run full acceptance test suite.

---

## 13. Definition of Done

A task is done only when:

- [ ] Code follows existing custom framework conventions; no new competing framework added.
- [ ] All affected migrations run up/down cleanly; seeders are idempotent.
- [ ] All endpoints for the slice implemented with validation, authorization, tenancy scoping, resource transformation, correct statuses/headers.
- [ ] Query params follow Section 4; no ad-hoc parsing.
- [ ] Mutations have transactions, proper locking where needed, audit logs, idempotency where required.
- [ ] Money uses decimal strings/integer math; stock never negative; balances derive correctly.
- [ ] Tests cover happy path, validation, auth/roles, tenant isolation, edge cases, and concurrency where relevant.
- [ ] OpenAPI updated and examples match actual responses.
- [ ] No secrets committed; logs sanitized; error responses contain no internals.
- [ ] `API_IMPLEMENTATION_NOTES.md` updated with framework mappings and any assumptions.

---

## 14. Appendices

### Appendix A — Query parameter cheat sheet

```text
GET /api/v1/sales?page=1&per_page=20&sort=-issued_at,invoice_number&search=acme&filter[status][in]=pending,overdue&filter[issued_at][gte]=2026-12-01&filter[issued_at][lte]=2026-12-31&filter[total][gte]=100&include=customer,items&fields[sales]=id,invoice_number,status,total,balance_due
```

```text
GET /api/v1/products?filter[stock_status]=low_stock&filter[type][in]=product,service&sort=stock_qty&search=terminal&include=category&with_summary=true
```

```text
GET /api/v1/notifications?cursor=eyJ...&per_page=50&filter[is_read]=false&sort=-created_at
```

```text
GET /api/v1/admin/ledger?filter[type][in]=credit,debit&filter[vendor_id]=01J...&filter[created_at][gte]=2026-12-01T00:00:00Z&sort=-created_at&search=INV-2051
```

### Appendix B — Example validation rules

| Field | Rules |
|---|---|
| `email` | required, string, max 190, valid email, lowercase, unique (context-specific) |
| `password` | required, string 8..128, not same as email, strength check |
| `phone` / `whatsapp` | string 7..32, normalize to E.164 if possible, digits/+ allowed |
| `sku` | required, string 1..64, uppercase alphanumeric plus `-_.`, unique per vendor |
| `money` | required/optional, decimal string or numeric, ≥ 0, max 2 fractional digits, ≤ 9999999999.99 |
| `quantity` | required integer 1..100000 |
| `id` | ULID 26 chars |
| `date` | `YYYY-MM-DD`, valid calendar date |
| `datetime` | ISO-8601 UTC (or offset converted to UTC) |
| `enum` | exact allowed values, lowercase |
| `items` | array 1..100; each item validated independently; errors keyed `items.0.quantity` |
| `notes` | string max 2000 (payee/note max 255 where specified) |

### Appendix C — Frontend-to-API mapping (for later wiring)

| Frontend page/action | API endpoints |
|---|---|
| `auth/register.html` | `POST /auth/register` |
| `auth/login.html` | `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me` |
| `home.html` dashboard/recent sales/alerts | `GET /store/dashboard`, `GET /sales?sort=-issued_at&per_page=5`, `GET /store/alerts`, `GET /notifications` |
| `inventory.html` product/category modals/steppers | `GET/POST/PATCH/DELETE /products`, `POST /products/{id}/stock-adjustments`, `GET /products/{id}/stock-movements`, `GET/POST/PATCH/DELETE /categories`, `GET /inventory/summary` |
| `categories.html` | `GET/POST/PATCH/DELETE /categories` |
| `sales.html` list/filters/receipt/mark paid | `GET /sales`, `GET /sales/{id}`, `GET /sales/{id}/receipt`, `POST /sales/{id}/payments`, `POST /payments/{id}/verify` |
| New Sale wizard (home/sales) | `GET /products`, `GET /customers`, `POST /customers`, `POST /sales`, `POST /sales/{id}/payments` |
| `customers.html` | `GET/POST/PATCH/DELETE /customers`, `GET /customers/{id}/statement`, `GET /customers/{id}/sales` |
| `expenses.html` | `GET/POST/PATCH/DELETE /expenses`, `POST /expenses/{id}/mark-paid`, `POST /expenses/{id}/mark-unpaid` |
| `reports.html` | `GET /reports/overview`, `/reports/sales`, `/reports/profit-loss`, `/reports/inventory`, `/reports/expenses`, `/reports/customers`, `/reports/cash-flow` |
| `admin/index.html` | `GET /admin/dashboard/summary`, `GET /admin/vendors`, `GET /admin/categories` |
| `admin/vendors.html` | `GET /admin/vendors`, `GET /admin/vendors/{id}`, vendor actions, `GET /admin/vendors/{id}/categories` |
| `admin/finance.html` | `GET /admin/finance/wallets`, `GET /admin/ledger`, `POST /admin/vendors/{id}/wallet-adjustments`, `GET /admin/withdrawals`, withdrawal actions |
| `admin/categories.html` | `GET /admin/categories` (read-only), `GET/PATCH /admin/settings` |
| `admin/plans.html` | `GET/POST/PATCH/DELETE /admin/plans`, `GET /admin/plan-billings` |
| `admin/reports.html` | `GET /admin/reports/statements`, `GET /admin/reports/overview` |
| `admin/support.html` | `GET/POST/PATCH /admin/tickets`, `/admin/tickets/{id}/messages`, `GET/POST /admin/broadcasts` |
| `admin/super-admin.html` | `GET/POST/PATCH/DELETE /admin/staff`, `GET /admin/audit-logs` |

### Appendix D — Demo seed data (align with existing HTML samples)

- **Vendor:** Northstar Studio LLC (`VND-101`), owner Alex Morgan (`+1 555-0112`), wallet `$12,450.00`, status active. Admin sample vendors: Bluewave Roasters (`VND-098`), Kora Boutique (`VND-104`, pending), Apex Tech Repairs (`VND-087`, suspended).
- **Categories:** Electronics, Accessories, Office Supplies, Professional Services, Subscriptions.
- **Products:** Wireless POS Terminal `SKU-1042` (product, cost 180, sell 289, stock 4, reorder 10, Electronics); Ergonomic Aluminum Stand `SKU-3190` (cost 42, sell 79, stock 46, Accessories); Thermal Receipt Paper (10-Pack) `SKU-8821` (cost 14, sell 24, stock 0, Office Supplies); Cloud Architecture Consulting `SVC-204` (service, $145/hr); UX & Accessibility Audit `SVC-512` (service, $1,850/pkg); Managed Hosting Retainer `SUB-089` (subscription, $450/mo).
- **Customers:** Acme Studio (`+1 555-0192`, open AR `$2,008.00`, 5 orders), Bluewave Cafe (`+1 555-0148`, settled), Brightline Co. (`+1 555-0133`, overdue `$580.00`, 2 orders), Nova Retail (`+1 555-0177`, settled, 12 orders).
- **Sales:** Paid Card `#INV-2050` Bluewave Cafe `$723.00` (Wireless POS Terminal ×2, Cloud Architecture Consulting ×1); Pending AR `#INV-2049` Acme Studio `$2,008.00`; Paid Transfer `#INV-2048` Nova Retail `$450.00`; Overdue `#INV-2046` Brightline Co. `$580.00` (Cloud Architecture Consulting ×4 hrs).
- **Plans:** e.g. Starter `$19/mo`, Growth `$49/mo`, Pro `$99/mo` with feature arrays.
- **Settings:** transaction_fee_percent `2.5`, min_withdrawal_amount `50.00`, currency `USD`.

### Appendix E — Reference OpenAPI snippet (auth header & error)

```yaml
openapi: 3.1.0
info:
  title: Pandora Books API
  version: 1.0.0
servers:
  - url: https://api.example.com/api/v1
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: opaque
  schemas:
    Problem:
      type: object
      required: [type, title, status, code]
      properties:
        type: { type: string, format: uri }
        title: { type: string }
        status: { type: integer }
        code: { type: string }
        detail: { type: string }
        instance: { type: string }
        errors:
          type: object
          additionalProperties:
            type: array
            items: { type: string }
        meta:
          type: object
          additionalProperties: true
security:
  - bearerAuth: []
```

### Appendix F — AI agent final response checklist

When you finish the implementation, report:
1. Files created/changed grouped by layer (routes, middleware, controllers, services, resources, migrations, tests, docs).
2. Framework mapping decisions in `API_IMPLEMENTATION_NOTES.md`.
3. Commands run for migrations/seeding/tests and their results.
4. Any endpoints or behaviors not implemented, with reasons (must be explicit — no silent gaps).
5. How to configure env vars (DB, token TTLs, CORS origins, rate limits) and run the API locally.
6. OpenAPI/docs URL and a sample authenticated request/response.
