# Frontend → Backend Handover Log (running)
**Purpose:** every frontend change made while testing against the local backend
(`integration-fixes` branch, running on this laptop) that requires backend work,
recorded as we go. At the end of the testing phase this doc goes to the backend
partner as the change list.

Status: 🔄 active — appended continuously. Priority: 🔴 blockers · 🟠 high · 🟡 nice.

---

## How to run the backend locally (for the partner's reference)
```
cd backend/skillhub-backend   # branch: integration-fixes
npm run start:dev             # http://localhost:3000 — swagger at /docs
```
The frontend `.env` currently points to `http://192.168.1.56:3000/api/v1`
(this laptop's LAN IP). To restore production:
`EXPO_PUBLIC_API_URL=https://skillhub-backend-3pqd.onrender.com/api/v1`

---

## 🔴 1. Booking list 500 (root cause PROVEN locally 2026-12-04, 15:08)
`GET /bookings/provider/incoming` and `GET /bookings/my` return 500
"An unexpected error occurred". **Live local capture:** the error is a
`GlobalExceptionFilter`-swallowed raw Postgres/data error — with the restored
DB the exact message was `Failed to list bookings: column bookings.scheduled_at
does not exist`. Local resolution: recreated `bookings` (+ history +
live-locations) to the shape `booking.repository.ts` writes today, list 200/401s
correct after. So the production 500 family = **schema/data drift inside the
bookings table** (missing column OR NULL `scheduled_at` rows — both produce the
same swallowed 500). Partner actions:
1. Run a schema-consistency check on the PRODUCTION bookings table vs
   `booking.repository.ts` toRow columns (esp. `scheduled_at` NOT NULL,
   `pricing_type`, `quoted_price`, `title`, `client_notes/provider_notes/admin_notes`).
2. Fix the mapper to fail-soft (never 500 a list over one bad row) — docs/BACKEND-FIXES.md §1.
3. Log real error messages (not "An unexpected error occurred") for 5xx so
   these get caught in one look next time.

## 🔴 8. CORS whitelist blocks mobile clients during expo dev
`main.ts` allow-lists only localhost dev + FRONTEND_URL origins; Expo dev
requests arrived with unknown origins → "Not allowed by CORS" repeatedly.
Locally set `FRONTEND_URL=*`. Partner should decide production policy (RN
native sends no Origin header, so prod may be safe — but confirm and document
it; recommend an explicit allowlist env in Render).

## 🔴 9. Local DB schema reconciliation (done locally; partner awareness)
Restored `rpscprhnzkshokscsihb` lagged the code: recreated bookings per current
repository, created `booking_status_history`, `payment_requests` (+
`providers`), applied all 20 repo migrations (255 statements), seeded 10
categories/40 skills. Recommend the partner run this reconciliation against the
LIVE project (`scripts/bootstrap-supabase.js verify` — added to repo) to catch
the same drift in production before launch.

## 🔴 2. Geo-aware provider search (needed by Nearby discovery, in build)
`ProviderSearchQuery` has no `lat`/`lng`/`radius` params and no per-result
distance. Frontend is shipping list-first discovery with client-side distance
filtering, but for the real product we need:
- `ProviderSearchQuery`: optional `lat` (double), `lng` (double), `radiusKm`
  (int, default 10)
- Response rows include `distanceKm` when lat/lng given, ordered ascending
Live `/settings/map` currently returns `{provider:"google_maps", apiKey:null,
isEnabled:false}` — the in-app map view auto-enables the moment a key is set.

## 🔴 3. Provider summary in service responses
`ServiceDto` carries `providerId` only. Cards need at minimum:
`providerSummary: { providerProfileId, fullName, avatarUrl, averageRating,
totalReviews, badgeVerified }` embedded on list + single-service responses
(prefer these exact names; frontend already reads `providerName`/`provider.*`
fallbacks).

## 🟠 4. Reviews / ratings module (new)
Backend has aggregate rating fields but NO submission endpoints. Frontend
backlog (strategy-reconciled) plans job-linked reviews: eligibility = eligible
completed jobs only; moderation hooks (flag/dispute); rating update to
ProviderProfile aggregates.

## 🟠 5. Server-side subscription visibility enforcement
Discover results should exclude EXPIRED subscriptions server-side (frontend
currently filters client-side from `subscriptionStatus`).

## 🟠 6. Push notifications
`POST/DELETE /notifications/me/push-token` exist — deployed-only. Confirm they
are merged into `integration-fixes` permanently and define the payload shape
the app should expect so expo-notifications can be wired.

## 🟡 7. Misc confirmed-works / verified items (for the record)
- Phone auth path verified: register/phone + login/phone resolve through the
  synthetic `phone_<digits>@skillhub.local` identity; OTP verify/resend (type
  'phone') — frontend normalises NG(11-digit 070x-091x) & MW(10-digit 07x-09x)
  numbers to local form before sending.
- KYC multipart submit contract (BASIC: idFront+selfie, idBack when
  documentType is two-sided) — frontend implemented; will test live here.
- Wallet deposit/withdrawal/payment-requests — frontend implemented honestly
  (PENDING until admin approval); will test live here.
- Account delete request/confirm flow — frontend implemented.

---

## 🔴 0. The repo's `.env` points at a DELETED Supabase project (new, 2026-12-04)
`SUPABASE_URL=https://rpscprhnzkshokscsihb.supabase.co` does not resolve — the
project no longer exists. The deployed backend works because Render's env vars
hold different (current) values that are NOT in the repo. Ask:
1. Replace the repo's `.env`/`.env.example` with the CURRENT project URL + keys
   (from Render → Environment), so the codebase is runnable by anyone again.
2. Optionally commit our `scripts/bootstrap-supabase.js` (added locally) so a
   fresh Supabase project can be stood up from the repo's own migrations.

The local test project now in use: `onwvzgsfcoytdrupseas.supabase.co`
(fresh schema applied from `supabase/migrations/*` — see bootstrap script).

---

### Progress 2026-12-04 (local E2E — verified working)
- Phone registration + 409-recovery + OTP verify → **logged in OK** (local)
- KYC multipart submission → **"queued for manual review" OK** (local)
  (side note: FaceDetectionService degraded — @tensorflow/tfjs-node not
  installed locally; KYC proceeds without it; partner confirms production has
  it or drops it deliberately)
- After the bookings-table recreation: /bookings/my + /provider/incoming
  return 401 correctly (authenticated test pending a provider account)
- Frontend warnings (ours, not backend's): expo-image-picker deprecation —
  will fix in the UI-polish phase

## 🟠 10. Calls — frontend built; backend confirmations needed (2026-12-04)
Frontend shipped: call service (all 6 endpoints), full-screen call overlay
(outgoing + incoming + mute/end + timer), incoming-call polling every 8s, and
the post-call "Did you agree a job?" outcome prompt (recorded locally, ready
for a server endpoint). Partner items:
1. Confirm Agora credentials (appId/appCertificate) are set on the deployed
   environment — `POST /calls/initiate` must return a usable appId+token.
2. Incoming-call PUSH payload: the current frontend polls
   `GET /calls/me?status=ringing` while foregrounded. Define and document the
   push payload (session id + channel? call session id is enough) so we can
   respond to background rings via expo-notifications.
3. Job-outcome: add an endpoint to record post-call outcomes
   (call-to-job conversion is the blueprint's key metric; frontend logs
   outcomes locally now: callId, peerId, outcome, timestamp).

## 🟠 11. Media module — profile photo uploads (added locally, needs mirror)
Added in the local backend (branch on this laptop): `src/presentation/media/
media.controller.ts` + registered `MediaModule` — `POST /media/avatar`
(JWT, multipart field `avatar`, max 5MB image) → uploads to a PUBLIC
`media` Supabase bucket at `avatars/{userId}.{ext}` → `{ avatarUrl }`.
The mobile Edit Profile screen now picks → uploads → stores the returned URL
via `PUT /auth/profile { avatar }`. Partner: mirror this module to production
(same route + bucket name), or tell us the production alternative and we
repoint the frontend.

*(new entries appended as testing proceeds)*

---

# LIVE integration pass — 2026-12-18 (production OpenAPI)

The frontend is being wired fully against the LIVE production backend
(`https://skillhub-backend-3pqd.onrender.com/api/v1`). The full spec was
fetched from `/docs-json` and every service call re-checked against it. A
cached copy lives at repo-root `.openapi-cache.json` (temporary, not for
commit). Findings below.

### Verifications of earlier items (live, 2026-12-18)
- **#1 (booking list 500) — resolved in production.** `GET
  /bookings/provider/incoming` without a JWT now returns a clean 401 envelope
  (`{ success:false, message:"Unauthorized" }`), not the 500 family. The
  schema-drift fix has evidently shipped. An authenticated smoke test remains
  (no credentials on our side), but the 500-symptom is gone.
- **#6 (push notifications) — endpoints exist and are now wired.** The app
  registers `POST /notifications/me/push-token { token, enabled? }` (idempotent
  upsert per the spec), `DELETE /notifications/me/push-token` on logout, and
  consumes `GET/PATCH /notifications/me/preferences(/:type)` for per-channel
  flags. Remaining ask from that item: the **incoming-call push payload**
  (see #10.2) is still undefined — define `data`-level keys so we can route a
  background ring to the call screen.
- **#10 (calls) — module confirmed live.** All six endpoints exist in the
  production spec. One contract fix applied on the frontend: `POST
  /calls/:id/answer` returns **InitiateCallResponseDto `{ session,
  agoraToken }`** (the local build returned a bare AgoraTokenDto). Agora
  appId/certificate availability on prod still unconfirmed (no JWT).
- **Verified unauth'd live shapes:** `/settings/map` → `{ provider:
  "google_maps", apiKey: null, isEnabled: false }` (map still disabled), and
  `/skill-categories` → the flat `SkillCategoryDto[]` the app already renders.

## 🔴 12. `POST /media/avatar` does NOT exist in production (new, 2026-12-18)
This is item #11 confirmed against the live deployment: the spec has no
`media` module and `POST /media/avatar` 404s. The mobile **Edit Profile →
avatar upload path is dead on production** (client-side it fails after the
photo picker). Partner: mirror the `MediaModule` (route `POST /media/avatar`,
JWT, multipart field `avatar`, ≈5MB, public bucket) OR give us the intended
production alternative (multipart to `/kyc/submit`-style route? Supabase
direct upload with a scoped key?) and we re-point the frontend. Until then the
avatar field on the profile screen silently reverts to the previous photo.

## 🔴 13. `GET /subscriptions/plans` is NOT public (new, 2026-12-18)
The spec lists `GET /subscriptions/plans` among the public GETs, but live it
returns a 401 envelope without a JWT. Plan pricing is exactly what a signed-out
prospective provider compares before registering, so please either mark it
`@Public` (like `/settings/map`) or confirm it must stay auth-gated — the
frontend currently fetches plans only after login, which loses the marketing
moment. (The app also consumes `POST /subscriptions/me { plan }`, `DELETE
/subscriptions/me`, `PATCH /subscriptions/me/auto-renew { autoRenew }` from
release — first real load on prod.)

## 🟠 14. `GET /subscriptions/me` response shape is underspecified (new, 2026-12-18)
The spec types the response as `{ type: "object" }` with no schema. The
frontend normalizes defensively (`{ subscription }`-wrapped, bare
`SubscriptionDto`, and `{ hasSubscription: false }`-style are all accepted, and
`null` means "never subscribed"). Please pin the actual shape (and whether a
provider with no subscription gets `{}` or a 404) in the next swagger drop —
a wrong guess here shows every new provider a phantom paid plan.

## 🟠 15. Frontend now exercises the full provider-extras + account surface on prod (new, 2026-12-18)
The app gained services for module family endpoints that had only existed in
the spec until now. On the next test window these will hit production for the
first time — watch the Render logs for the first calls:
- Provider extras: `GET/POST/PUT/DELETE /providers/me/{skills,
  certifications, portfolio}`, `GET /providers/me/availability`, `POST
  …/availability/{schedules,exceptions}` + their DELETEs, `GET
  /providers/available-now`, `GET /providers/top-rated`, `GET
  /providers/:id/availability, /skills, /certifications, /portfolio`.
- Account: `GET/PUT /users/me(/profile)`, `PUT /users/me/last-seen`
  (foreground pings — tell us if this needs a rate limit or a longer
  interval), `GET/PUT /users/me/social-links(/:platform)`, `GET/PUT
  /users/me/privacy`, `GET /users/blocks`, `POST/DELETE /users/block/:id`,
  `POST /users/report/:id`, referrals (`GET …/referrals[/stats]`, `POST
  …/referrals/apply { code }`), `GET /clients/me/locations[...]/live`.
- Wallet additions: `GET /wallets/me/transactions/:id`, `GET
  /wallets/me/payment-requests/:id`, `GET /wallets/escrow/booking/:bookingId`
  (booking detail will show real escrow state; the app treats 404 as "no
  escrow yet" — confirm that's the right empty signal).
Pagination shapes (`{ items, total }` / `{ notifications, total, unreadCount)`
/ `{ sessions, total }` / `{ skills, total }`) were normalized client side
from the spec — flag if any list actually keys differently.

## 🟡 16. Suggest taxonomy endpoints — confirmation of the review queue (new, 2026-12-18)
The service-form lets providers suggest a missing skill
(`POST /skills/suggest { name, categoryId }`) or category
(`POST /skill-categories/suggest { name, description? }`). Existing admin
items cover the review surface; please confirm the "suggestion pending"
experience: we tell users their suggestion is under review — if there is any
way for the provider to learn when it's approved (a `GET
/skill-categories?isActive=false&mine=true`-flavored read or a notification),
point us at it; `POST /notifications/me`-style custom events would reach the
provider automatically through the wired push token (see #6).

## 🟡 17. Still open from earlier items (unchanged, 2026-12-18)
- #2 geo-aware provider search (lat/lng/radiusKm + distanceKm) — still
  shipping list-first discovery with client-side filters.
- #3 provider summary embedded in `ServiceDto` — the live spec still carries
  `providerId` only; provider cards degrade to generic labels rather than
  fake names.
- #4 reviews/ratings module — no submission endpoints in the live spec.
- #10.3 post-call job-outcome endpoint — frontend still logs outcomes locally.
- #11 media module — escalated as #12 above; production alternative needed.
- CORS (#8) and repo `.env` Supabase drift (#0) — no backend response yet.

---

