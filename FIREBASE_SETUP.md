# Firebase local setup

The local Firebase CLI alias `default` points to `littlefin-stream-cfe30`.
The explicit Firestore configuration targets the `(default)` database in
`nam5`; the existing `littlefin-stream-db` database is not targeted by this
configuration.

The emulator commands below use the synthetic `demo-littlefin-stream` project
and do not connect to production.

## Local Firestore emulator

The emulator scripts use `demo-littlefin-stream`, a synthetic emulator-only
project name. It is not a real Firebase project ID. The rules test context
uses the default Firestore database, matching the explicit `(default)` target
in `firebase.json`.

Run the security-rule tests (the command starts and stops the Firestore
emulator):

```sh
npm run test:rules
```

To run the Firestore emulator interactively instead:

```sh
npm run emulators
```

The Auth emulator listens on `127.0.0.1:9099`; Firestore listens on
`127.0.0.1:8080`. Stop the interactive emulators with Ctrl+C. Firebase CLI
downloads emulator runtimes on first use. The installed Firebase CLI 16.0.1
requires JDK 25 or newer. If another Java version is earlier on `PATH`, select
a JDK 25 installation in the current PowerShell session before running either
command:

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-25"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
npm run test:rules
```

Use The same environment setup before `npm run emulators`. These commands do not
change the machine-wide Java configuration. Rules tests create synthetic
authenticated contexts with trusted custom claims; they do not create real
Firebase Auth users.

## Assumptions in the initial rules and tests

- Orders are readable only by callers whose verified Auth token has the
  trusted `admin: true` custom claim. Direct client order writes are denied,
  including writes by admins; critical changes are reserved for validated
  Cloud Functions.
- A customer document may contain `authUid`. A signed-in user can read only
  the document whose `authUid` equals their UID. Customer writes and customer
  list queries are denied to clients.
- Admin profile documents are not an authorization source. Claims must be
  assigned through a trusted process, never by client writes.
- Admins can read settings, but client writes are denied and must later pass
  through validated server operations.
- Tests seed fixtures with the rules disabled. The `admin: true` token used in
  tests is synthetic and does not create a real admin account.

## Node runtimes

`functions/package.json` pins the Cloud Functions runtime to Node.js 22.
The root Vite package allows Node.js `>=22 <27`, but that does not change the
Functions runtime. The workstation used for the last validation has Node.js
26 and no Node.js 22 installation, so those results are compatibility checks,
not a Node.js 22 certification. Install the official Node.js 22 LTS Windows
MSI from [nodejs.org](https://nodejs.org/en/download), reopen PowerShell, and
verify `node --version` reports `v22.x` and `where.exe node` resolves to that
installation before repeating Functions tests and the build.

The installed Firebase CLI also needs JDK 25 or newer. Select it in the
current PowerShell session as shown above; this does not change system-wide
Java settings.

## Local frontend and Functions integration

The storefront and admin page use Vite modules. Copy `.env.example` to
`.env.local` and fill the public `VITE_FIREBASE_*` values from the registered
Firebase Web app. The App Check site key is also public configuration. Never
put service-account credentials, an App Check provider secret, tracking
secret, or any other private token in `.env`, a `VITE_*` variable, or the
frontend.

The Functions Emulator reads its local secret override from
`functions/.secret.local`. Create a throwaway value locally (do not reuse a
production value) with:

```powershell
node -e 'require("node:fs").writeFileSync("functions/.secret.local", "TRACKING_TOKEN_SECRET=" + require("node:crypto").randomBytes(48).toString("base64url") + "\n", { mode: 0o600 })'
```

This ignored file is not tracked. If the secret is missing or shorter than
32 bytes, `createOrder` fails with `failed-precondition` before recording an
order. `functions/tests/emulator.test.js` verifies that the idempotency record
and order are not created in that case. Do not copy a production secret into
the emulator.

Run local checks from the repository root:

```powershell
npm run emulators
npm run test:rules
npm run test:functions
npm run build
```

`npm run test:rules` runs against the Auth and default Firestore emulators.
`npm run test:functions` runs server-side order, folio, inventory, and
rate-limit tests against the Firestore emulator. The emulators use only the
synthetic `demo-littlefin-stream` project. The emulator configuration skips
App Check; no debug token is required or embedded here.

## App Check status and setup

The web client initializes Firebase App Check with
`ReCaptchaEnterpriseProvider` when `VITE_FIREBASE_APPCHECK_SITE_KEY` is
configured. All 15 callable Functions set `enforceAppCheck: true`; missing or
invalid App Check tokens are rejected before the callable handler runs. The
site key is therefore required in the Render build environment. `.env.example`
is a reference file and is not loaded by Vite automatically.

1. Register the Firebase Web app under Firebase Console → App Check. For a new
   web integration, configure a reCAPTCHA Enterprise provider and use its
   **site key** as `VITE_FIREBASE_APPCHECK_SITE_KEY`. Keep the provider's
   secret key in its trusted Google/Firebase configuration, never in the
   frontend or Render environment.
2. Add the production domains to the provider's allowed domains and Firebase
   Authentication authorized domains.
3. Set the site key in local `.env.local` and the Render build environment.
   Exercise catalog, checkout, tracking, and admin callables over HTTPS before
   deploying this Functions revision.
4. Review App Check request metrics for legitimate storefront and admin
   traffic. Enforcement is configured in callable code, not solely by a
   Firebase Console toggle.
5. Local emulator tests use synthetic App Check tokens and skip token-signature
   verification. They verify enforcement and authorization flow, but do not
   validate production reCAPTCHA token issuance.
6. The app's custom-claim authorization remains required; App Check does not
   replace Authentication or server-side authorization.

The current frontend uses Firebase Authentication for admin login and callable
Functions for all catalog, order, tracking, and admin operations. It does not
read or write Firestore directly from the browser; Firestore Rules still deny
direct client writes. Revisit Firestore App Check enforcement if direct web
Firestore access is ever introduced.

## Folios

The server creates canonical folios as `LF-YYYYMMDD-######` using the UTC
date and a Firestore transactionally incremented per-day counter.
`getOrderStatus` validates the same format, and the checkout uses the folio
returned by the server. The old browser `generarID()` helper uses a different
timestamp/random format but has no call sites; it is not the active checkout
generator. The tracking page and browser response validator accept a broader
`LF-...` pattern than the server issues.

Recommendation: keep the server-generated format for existing orders and do
not rewrite historical folios. Before production, inspect any existing
production folios and keep the order counter in the same `(default)` database.
The six-digit sequence has a theoretical edge at 1,000,000 orders on one UTC
day: `padStart` would emit seven digits while the tracking validator requires
six. This is unlikely at current scale, but a format/capacity change should be
designed and tested consistently across the server, tracking validator, admin
search, and historical records before that volume is possible.

## Admin access audit

`/admin` is a static login page, not a network-level private route. It has no
public registration and displays admin data only after Firebase Authentication
reports a verified email and trusted `admin: true` custom claim. Every
`admin*` callable independently checks that claim; direct browser Firestore
writes are denied by Rules. Admin data includes customer contact details.
Inventory lists omit credential values; an authorized assignment can return a
credential to the admin session only after payment is manually marked
`PAGADO`. The panel does not send credentials or payment notifications.

Render serves `dist/admin.html` and `dist/gracias.html` as static files. Since
there is no tracked `render.yaml`, configure these **Rewrite** rules in the
Render Static Site dashboard if extensionless routes are required:

| Source | Destination | Action |
| --- | --- | --- |
| `/admin` | `/admin.html` | Rewrite |
| `/gracias` | `/gracias.html` | Rewrite |

These are routing conveniences only; they do not make `/admin` an
authorization boundary. Server callable checks are the security boundary.

## Render, DNS, and production checklist

There is no tracked `render.yaml`, so inspect the Static Site settings in the
Render Dashboard; they cannot be confirmed from this repository. Verify the
service uses build command `npm ci && npm run build`, publish directory `dist`,
and the intended service subdomain `littlein-stre.onrender.com`. Set all
required public Firebase build variables there, including
`VITE_FIREBASE_APPCHECK_SITE_KEY`, before a production build.

The custom domains currently expected by project documentation are
`littlefinstream.com` and `www.littlefinstream.com`. A read-only DNS check on
2026-12-29 returned `NXDOMAIN` for both; the Render origin resolved and
responded HTTP 200. No Render or DNS configuration was changed.

After confirming both custom domains are added to the correct Static Site in
Render Dashboard → Settings → Custom Domains, verify these DNS targets with
the registrar:

| Host | Record | Target |
| --- | --- | --- |
| `www` | `CNAME` | `littlein-stre.onrender.com` |
| `@` (apex), preferred | `ANAME` or `ALIAS` (or provider-supported CNAME flattening) | `littlein-stre.onrender.com` |
| `@` (apex), only if ANAME/ALIAS/flattening is unavailable | `A` | `216.24.57.1` |

Do not configure both apex alternatives. Render recommends removing conflicting
`AAAA` records; if using Cloudflare, follow Render's provider-specific guidance
and use CNAME flattening for the apex rather than the A-record fallback. After
DNS propagation, use **Verify** in Render and wait for its TLS certificate
status to become active. Confirm Firebase Authentication and App Check allow
both custom hostnames. The checkout builds tracking links from the current
site origin, so a live custom domain will be used once it serves the site.

Additional manual prerequisites before production:

1. Install and validate Node.js 22, then repeat tests under that runtime.
2. Register the production Firebase Web app, configure public environment
   variables, Auth authorized domains, and App Check as above.
3. Create `TRACKING_TOKEN_SECRET` in Secret Manager through the interactive
   Firebase CLI prompt:

   ```powershell
   firebase functions:secrets:set TRACKING_TOKEN_SECRET --project littlefin-stream-cfe30
   ```

   Supply a newly generated value with at least 32 bytes of entropy only at
   the prompt. Never put it in a command argument, source file, `.env`, or
   Render setting.
4. Assign `admin: true` only from a trusted operator environment after
   verifying the intended account. This repository creates no admin users and
   exposes no claim-grant endpoint.
5. Review the local TTL index for `rateLimits.expiresAt`, cost/retention,
   Functions IAM/billing, backups, privacy/retention, and monitoring. The TTL
   index has not been deployed.
6. Confirm the Render App Check site key and Firebase configuration are present
   in the production build environment; confirm DNS/TLS and both extensionless
   rewrites after the operator updates them.

No Firebase rules, Functions, Render settings, DNS records, users, or payment
services were changed remotely during this work.
