# LITTLEFIN STREAM Cloud Functions

This directory is a self-contained Firebase Functions v2 backend. It uses the
Admin SDK's **default Firestore database** only (`getFirestore(app)` with no
database ID); it never selects `littlefin-stream-db`. The function region is
`us-central1`.

The order catalog is the 34 name/price pairs copied from the current
`agregarCarrito(name, price)` entries in `index.html`. Browser-supplied prices
are ignored. Admin product overrides and additional products live in Firestore
only after an authenticated administrator changes them; nothing is seeded into
production.

The button arguments, not card headings, define server catalog names. Existing
gaming-card heading/button mismatches were preserved rather than normalized:
the `$530` Xbox heading says “Xbox Game Pass Ultimate - 1 Mes” while its button
uses `Xbox - Game Pass`; the `$260` Xbox heading says “Xbox Game Pass Essencial
• 1 Mes” while its button uses `Xbox - Tarjeta $260`. Other gaming headings
also use decorative punctuation that differs from button argument text. No
storefront or display text is changed by this backend.

### Canonical checkout catalog

The client sends each button's exact first argument as `items[].name`. Prices
below are whole MXN pesos from each button's second argument; clients must not
send or rely on prices.

| Exact `agregarCarrito` name | Price |
| --- | ---: |
| `Netflix 1 Mes` | 110 |
| `Spotify 1 Mes` | 50 |
| `Disney+ 1 Mes` | 70 |
| `Prime Video` | 40 |
| `YouTube Premium` | 65 |
| `Fox One` | 65 |
| `HBO Estándar` | 45 |
| `Apple TV` | 45 |
| `VIX 1 Mes` | 35 |
| `Crunchyroll` | 45 |
| `Paramount+` | 40 |
| `VIX 2 Meses` | 60 |
| `Combo Streaming PRO` | 199 |
| `Combo Entretenimiento` | 139 |
| `Combo Sport` | 240 |
| `Combo Arcoiris` | 110 |
| `Combo Chico` | 110 |
| `Combo Niño` | 125 |
| `Combo Campana` | 165 |
| `Combo Básico` | 69 |
| `Free Fire - 100 diamantes + 10 bonus` | 49 |
| `Free Fire - 310 diamantes + 31 bonus` | 89 |
| `Free Fire - 520 diamantes + 52 bonus` | 129 |
| `Free Fire - 1060 diamantes + 106 bonus` | 229 |
| `Free Fire - 2180 diamantes + 218 bonus` | 409 |
| `Free Fire - 5600 diamantes + 560 bonus` | 979 |
| `Roblox - Tarjeta $260` | 260 |
| `Roblox - Tarjeta $340` | 340 |
| `PlayStation - Tarjeta $220` | 220 |
| `PlayStation - Tarjeta $520` | 520 |
| `Xbox - Game Pass` | 530 |
| `Xbox - Tarjeta $260` | 260 |
| `Google Play - Tarjeta $140` | 140 |
| `Google Play - Tarjeta $360` | 360 |

## Callable API contract

All APIs are callable functions (POST through the Firebase callable protocol).
Admin amount fields named `*Minor` are integer MXN centavos. Public checkout
amounts are decimal MXN pesos rounded to two decimals. IDs and tokens are
opaque strings. Errors use callable `HttpsError` codes with non-sensitive messages.
No browser should write orders, customers, products, settings, inventory, or
audit documents directly.

### Public checkout

**`createOrder`**

Request:

```json
{
  "requestId": "random-client-generated-id-16-chars-or-more",
  "customerName": "Customer Name",
  "paymentMethod": "Transferencia",
  "items": [
    { "name": "Netflix 1 Mes", "quantity": 2 }
  ]
}
```

`requestId` is the idempotency key (16–128 ASCII letters, digits, `.`, `_`,
`:`, or `-`). `customerContact` is an optional
email-or-phone field for administrator customer records; it is not required for
checkout or included in public responses.
`items` has 1–20 entries; quantities are integers from 1–99, with at most 100
units per order. Duplicate product lines are combined. The name must exactly
match an enabled server catalog product. Any client `price` property is
ignored. A 5% discount applies to 3–5 total units and 10% to 6 or more.
`paymentMethod` must exactly match `Transferencia`, `Link de pago`, or
`Efectivo`. It is only an unverified customer selection; it does not mark
payment as received or call a payment provider.
Reusing a key with identical input returns the same order and token; reusing it
with different input fails.

Response:
`{ order: { folio, customerName, paymentMethod, items: [{ name, unitPrice, quantity }], subtotal, discount, total, orderStatus, paymentStatus, deliveryStatus, createdAt }, trackingToken }`.
Initial order, payment, and delivery statuses are all `PENDIENTE`. Order
statuses transition among `PENDIENTE`, `CONFIRMADO`, `EN_PROCESO`,
`ENTREGADO`, and `CANCELADO`. Payment statuses are `PENDIENTE`, `PAGADO`,
`FALLIDO`, and `REEMBOLSADO`. Items use canonical server names and
whole-peso `unitPrice` values. `subtotal`, `discount`, and `total` are decimal
MXN pesos. `createdAt` is an ISO 8601 string. The `trackingToken` is returned
only to the checkout caller; Firestore stores only its SHA-256 hash. Preserve
both the folio and token to check status.

**`getOrderStatus`**

Request: `{ "folio": "<order.folio>", "trackingToken": "<token returned by createOrder>" }`.
Response is the order object directly:
`{ folio, customerName, paymentMethod, items: [{ name, unitPrice, quantity }], subtotal, discount, total, orderStatus, paymentStatus, deliveryStatus, createdAt }`.
The token hash must match the order and the folio must match that same order.
`createdAt` is an ISO 8601 string. It never exposes inventory credentials or
internal IDs.

**`getStoreCatalog`**

Returns the current public catalog as `{ products: [{ name, price, active }] }`.
Prices come from the server catalog plus administrator-approved overrides;
custom products not present in the storefront are not returned.

### Administrator callables

Every `admin*` callable requires an authenticated Firebase user with the exact
custom claim `context.auth.token.admin === true`.

| Export | Request | Response |
| --- | --- | --- |
| `adminDashboard` | `{}` | `{ orderCounts, totalOrders, paidOrders, deliveredOrders, salesMinor, customerCount, recentOrders }` |
| `adminListOrders` | `{ "status?": "PENDIENTE", "search?": "LF-... or exact customer name", "limit?": 50, "after?": "orderId" }` | `{ orders, nextCursor }` |
| `adminUpdateOrder` | `{ "orderId": "...", "updates": { "paymentStatus?": "PENDIENTE\|PAGADO\|FALLIDO\|REEMBOLSADO", "deliveryStatus?": "PENDIENTE\|EN_PROCESO\|CANCELADO" } }` | Updated admin order |
| `adminListCustomers` | `{ "search?": "exact customer name or contact", "limit?": 50 }` | `{ customers: [{ customerId, name, contact, orderCount, lastOrderId, lastOrderAt }] }` |
| `adminGetCustomer` | `{ "customerId": "..." }` | One customer record with the fields above |
| `adminListProducts` | `{}` | `{ products: [{ name, price, active, custom }] }` |
| `adminSetProduct` | `{ "name": "...", "price": 110, "active?": true }` | `{ name, price, active, custom }` |
| `adminGetSettings` | `{}` | `{ settings: { storeName, supportContact, ordersEnabled, notice } }` |
| `adminSetSettings` | `{ "settings": { "ordersEnabled?": true, "storeName?": "...", "supportContact?": "...", "notice?": "..." } }` | `{ settings }` |
| `adminListInventory` | `{ "status?": "available", "limit?": 50 }` | `{ inventory: [{ inventoryId, productName, status, assignedOrderId, createdAt }] }` |
| `adminAddInventory` | `{ "productName": "...", "secret": "delivery value" }` | `{ inventoryId, productName, status }` |
| `adminAssignInventory` | `{ "orderId": "...", "inventoryId": "..." }` | `{ orderId, folio, status, deliveryStatus, deliverySecret }` |

Admin order responses may include customer name/contact, but never include
tracking tokens/hashes or inventory secrets. Inventory list/add responses
never echo the stored secret. `adminAssignInventory` is the deliberate
administrator-only delivery action that returns a matching secret; it requires
the order's payment to have been marked `PAGADO`. The current delivery action
assigns one inventory item at a time and marks the order `EN_PROCESO` while
units remain, then `ENTREGADO` when all ordered units have been assigned.
Delivery state cannot be changed after fulfillment starts. Payment is only an administrator-entered state:
there is no payment provider, notification sender, or other external side
effect.

All 15 callable Functions enforce App Check with `enforceAppCheck: true`.
Production builds must configure `VITE_FIREBASE_APPCHECK_SITE_KEY`; without it,
the web client refuses Firebase initialization rather than issuing calls that
the backend will reject. The local emulator client uses a synthetic App Check
token accepted only by the Functions Emulator, which skips token-signature
verification. Never use that emulator provider in production.

The public callables enforce per-client-IP limits of 6 order-creation attempts,
30 tracking lookups, and 120 catalog reads per fixed one-minute window. Only a
SHA-256-derived client key is stored in the `rateLimits` collection; the local
index configuration includes an `expiresAt` TTL policy. It has not been
deployed. Rate limiting reduces abuse but is not a substitute for App Check or
infrastructure-level controls.

Every order creation and administrator mutation writes an audit record without
customer contact details or secret values. No request/customer/token/secret
values are logged.

## Local setup and tests

Requires Node.js 22 and npm. From this directory:

```sh
npm install
npm test
```

Pure tests run without Firebase credentials. Firestore integration tests are
skipped unless `FIRESTORE_EMULATOR_HOST` is set. The HTTP App Check test also
requires the Functions Emulator; it skips if that emulator is not listening.
To run service-level tests against a local Firestore emulator, use a synthetic
project ID and local-only values, for example:

```powershell
$env:GCLOUD_PROJECT = "demo-littlefin-stream"
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
$env:TRACKING_TOKEN_SECRET = "local-only-secret-at-least-32-bytes-long"
npm test
```

From the repository root, `npm run test:functions` runs the tests with both
Firestore and Functions emulators. `npm run emulators` starts Auth, Firestore,
and Functions under the synthetic `demo-littlefin-stream` project. Before
starting the Functions emulator, create its ignored `functions/.secret.local`
override with a throwaway value:

```powershell
node -e 'require("node:fs").writeFileSync("functions/.secret.local", "TRACKING_TOKEN_SECRET=" + require("node:crypto").randomBytes(48).toString("base64url") + "\n", { mode: 0o600 })'
```

Never use a production secret for local testing. `createOrder` checks the
secret before rate limiting or any database write. If it is missing or shorter
than 32 bytes, it fails with `failed-precondition`; an emulator test verifies
that neither an order nor its idempotency record is created.

`functions/package.json` declares Node.js 22 for deployment. If the local
machine has a different runtime, install Node.js 22 LTS from
[nodejs.org](https://nodejs.org/en/download), reopen the shell, confirm
`node --version` reports `v22.x`, then run `npm run test:functions` and
`npm run build`. A test run on another Node version is not a Node 22 runtime
certification.

## Deployment and integration blockers

- The backend, storefront integration, and Firebase emulator configuration are
  local only. No Firebase Rules, Functions, Render assets, or production data
  were deployed or changed remotely.
- Production checkout requires an operator-managed Secret Manager value named
  `TRACKING_TOKEN_SECRET` with at least 32 bytes of entropy. This code does not
  create or provision it. Set it interactively with
  `firebase functions:secrets:set TRACKING_TOKEN_SECRET --project littlefin-stream-cfe30`;
  do not pass its value as a command argument or store it in the repository,
  frontend variables, or Render environment.
- The root Firestore rules deny direct browser writes to backend-owned
  collections. Admin SDK operations still require their own callable claim
  checks because the Admin SDK bypasses those rules.
- No admin-claim grant endpoint exists. A trusted operator must set the
  `admin: true` custom claim out-of-band using a secure Admin SDK environment
  after verifying the intended account; do not expose claim assignment to
  public clients.
- Payment verification is a manual administrative action; there is no payment
  provider or automatic confirmation. Notifications are not sent. The web
  client uses reCAPTCHA Enterprise App Check in production and every callable
  enforces its token. Verify Render's site-key configuration and monitor
  legitimate request metrics before deployment. Review fulfillment,
  retention/privacy, and Firestore TTL configuration before production. This
  backend must be emulator-tested before deployment.
