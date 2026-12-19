# NEARBY — Strategy Reconciliation & Execution Backlog (2026-12-04)

Source: the 2027 blueprint (owner-returned ChatGPT strategy). Cross-checked by me
against the backend source and LIVE endpoints. Rule applied everywhere: *endpoint
exists ≠ production-ready*.

Verdict on the blueprint: **accepted as the operating plan**, with these
corrections where it over- or under-shoots the backend reality. The blueprint's
own core insight becomes the build thesis:

> **Build the call-to-job system, establish a concentrated provider network, and
> let trust data become the moat. Do not build a bigger NEARBY before proving
> the smaller NEARBY works.**

## 1. Corrections to the blueprint (from ground-truth checks)

| Blueprint item | Reality check | Resolution |
|---|---|---|
| Basic ratings & reviews (v1.0) | Backend has **NO reviews endpoints** (verified — no review/rating submission routes anywhere) | **Backend ask #4** (below). Frontend shows aggregate rating only until then. Job-linked reviews land when the module ships (v1.1 realistic) |
| Map discovery with distance sort | `GET /providers/search` accepts skill/availability/badge/minRating/paging — **NO lat/lng/radius params**; `GET /settings/map` returns `{google_maps, apiKey: null, isEnabled: false}` | Build **list-first nearby discovery** (expo-location + distance filtering on provider locations); map view becomes renderable the day the partner sets the key. **Backend ask #2** (below) covers server-side geo-sort |
| Post-call job confirmation, call history | Calls module exists (initiate/answer/reject/end/token/history). No post-call outcome model | Call→job prompt **maps onto the existing booking system**: "agreed a job?" → create booking (POST /bookings) with agreed price note. No new backend module needed. Outcome options "not agreed / no answer / still discussing" are client-side state feeding analytics later |
| Subscription visibility enforcement | Backend subscriptions module exists (plans/subscribe/cancel/auto-renew charged to wallet) + `subscriptionStatus` on provider profile | Enforce in UI: expired providers don't appear in discovery filters; **backend ask #5** for server-side enforcement |
| Provider analytics, missed-call insights, dashboards | Call history endpoint exists (GET /calls/me); no analytics aggregation | v1.1–v1.2; simple stats computed from call history first |
| Referral rewards | Backend referral endpoints exist + unused in app | v1.1 with activation-gated rewards per blueprint |
| Payment gateway | Backend gateways enum: paychangu/onekhusa/manual + admin gateway diagnostics | Paystack/Flutterwave/Malipo are partner decisions; current admin-approved reconciliation matches the blueprint's "initial pilot" stage. **Backend ask #6** |

## 2. What we have ALREADY built that the blueprint's v1.0 requires
(verified end-to-end where noted)
- Phone-first OTP auth (both NG + MW formats) — register/login/403/409 recovery
- Role-scoped navigation: provider-only sees only Provider hub/Wallet/Profile
- NEARBY brand tokens + Inter (guidelines §1-3)
- Booking lifecycle w/ real cancel reasons + history timeline (participant-verified)
- Real KYC submission (+ status/rejection UI); trust data via /kyc/trust ready
- Honest wallet + payment-request tracker (deposit/withdrawal —
  demoted per blueprint: **no longer a launcher dependency**, kept as tool)
- Real account deletion (Play's external-deletion requirement covered in-app;
  external web resource still needed — partner item)
- In-app Terms & Conditions (full launch-version document)
- Notifications list + unread count (60s poll)

## 3. The build queue (unchanged order, blueprint-aligned)

**Batch 2 — Nearby discovery (IN PROGRESS; expo-location installed)**
List-first: client location (graceful denial fallback → typed city/area),
`GET /providers/search` + `GET /providers/available-now`, NEARBY provider card
(photo, name, skill, rating, verified badge, distance, jobs completed —
ProviderProfileDto has all fields), filters (skill category, available-now,
min rating). Map view renders when partner sets the key.
→ new `src/screens/home/NearbyScreen` replaces Home as the client landing tab.

**Batch 3 — Calling (the heart)**: `@react-native-agora` + call screens wired to
/calls endpoints, expo-notifications (push ring + token registration),
post-call job prompt → optional booking creation → "how was it?" state.
Call history screen. Safety: no plaintext numbers, rate limits, report/block
from call history (backend has block/report — unwired; small UI addition).

**Batch 4 — Subscriptions UI**: plans screen (trial status, weekly/monthly,
auto-renew toggle, pay via wallet per current backend), visibility-state banner
for providers ("visible until 24 Dec" / "expired — go visible").

**Batch 5 — v1.1 fast-follow**: block/report UI, referrals (activation-gated),
saved providers (needs backend favourites endpoints — new ask), weekly provider
stats from call history.

## 4. Backend partner asks (docs/BACKEND-FIXES.md supersedes these notes)
1. (unchanged #1) bookings-list 500 fix — blocks both booking tabs
2. **Geo search**: extend ProviderSearchQuery with lat/lng/radius + return
   distance (km) per provider in search results; include providerSummary
   (fullName/avatar/rating/badge/jobs) on service responses
3. **Map config**: set Google Maps API key + `isEnabled: true` on the deployed
   /settings/map (the app renders the map view automatically when present)
4. **Reviews module**: job-linked ratings/reviews submission with eligibility
   rules (eligible completed jobs only), moderation hooks
5. **Visibility enforcement**: discovery results exclude EXPIRED subscriptions
   server-side
6. **Gateway decision**: Paystack/Flutterwave/Malipo evaluation; webhook with
   idempotency, unique payment references, audit trail
7. (unchanged) keep deployed-only endpoints permanent; deposit SLA confirmation

## 5. Non-frontend items the blueprint assigns to the owner
- **Hosting upgrade** (launch blocker): Move API + DB off Render free tier to a
  paid, backed-up config before public access (a 1-minute cold start is fatal
  for a calling-first product)
- Privacy policy standalone hosting (in-app §17 exists; Play needs a URL)
- Data-protection compliance reviews (NDPA 2023 Nigeria, Data Protection Act
  2024 Malawi)
- Agora cost monitoring dashboard (10k free minutes/month baseline)
- Port Harcourt recruitment funnel: first 100 verified providers per the
  blueprint distribution; QR profile cards once shareable profile ships (v1.1)
