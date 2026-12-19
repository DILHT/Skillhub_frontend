# NEARBY — Product Vision vs. Built Frontend (Gap Analysis)
2026-12-03. Sources: `nearby_app_engineering_guide.pdf` (FINAL), `NEARBY_Digital_SkillHub_Company_Business_Profile.pdf`, `NEARBY_Frontend_Brand_Guidelines.pdf` (v1.0, Aug 2026), `NEARBY_Platform_Terms_and_Conditions_Launch_Version.pdf`.

## The core finding

The documents describe NEARBY as a **"Find → Call → Agree → Done" platform** in the shape of Bolt for skilled services:

> Client searches nearby providers → views profile (photo, skill, rating, verified badge, distance, jobs completed) → **in-app VoIP call** → agrees price over the call → service happens → **payment settles directly, person-to-person** (cash/bank transfer). NEARBY takes **0% of the service money**. Revenue = **provider subscriptions for visibility** (14-day trial → weekly/monthly). In-app messaging, ratings/reviews, availability calendars, and booking management are **explicitly listed as FUTURE features** — "not requirements for the initial launch."

The frontend (and much of the deployed backend) instead implements the **future/secondary model**: service listings + bookings + wallet/escrow + admin-approved deposits. That is why the app "doesn't feel like NEARBY": **the core loop the company intends — search → profile → call — is the part that isn't built in the app.**

What resolves the tension: the Terms & Conditions (and the deployed backend) permit BOTH models — the T&C's wallet section says NEARBY "may facilitate service payments… fees and commissions" where available. So the pragmatic path is: **build the docs' core loop on the backend capabilities that already exist, keep the booking system as the secondary "get it done" tool, and stop making escrow the story.**

---

## A. What the docs REQUIRE that the frontend doesn't have (with backend status)

| # | Docs requirement | Backend support | Frontend status |
|---|---|---|---|
| A1 | **Phone-number registration + OTP** (primary identifier for both roles) | ✅ `POST /auth/register/phone`, `/auth/login/phone`, resend-otp | ❌ Email-only UI. **Highest-impact build** — the docs make the phone the identity. |
| A2 | **Nearby map discovery** — providers sorted by distance, `is_visible` only | ✅ `GET /providers/search` (skill/lat/lng/radius), `/providers/available-now`, `/providers/top-rated`, `GET /settings/map` (SDK config), `PUT /clients/me/locations/live` | ❌ No map, no location, no distance. Category/text-search browse only. **Second-highest build.** |
| A3 | **Provider card = photo, name, skill, rating, verified badge, distance, jobs completed** | ✅ ProviderProfileDto: averageRating, totalJobsCompleted, badgeVerified, isCertified, responseRate… | ⚠️ Cards are service-listing-centric with placeholder provider data (ghost-provider mitigation in place). Needs a real **provider-card** as the lead UI. |
| A4 | **In-app VoIP calling as the primary connection** | ✅ Full calls module: `POST /calls/initiate` (Agora token), answer/reject/end, token refresh, `GET /calls/me` | ❌ No call UI, no Agora SDK. Docs: "never render contact parameters in the UI" → `tel:` links are not the vision. **Third build.** |
| A5 | **In-app calling triggers high-priority push to provider** | ✅ push-token endpoints deployed; ❌ no push infra in app | ❌ Without push, incoming calls can't ring. Push build required with A4. |
| A6 | **Subscription = visibility** provider pays; clients free | ✅ `/subscriptions/plans`, `GET/POST/DELETE /subscriptions/me`, auto-renew toggle | ❌ ZERO subscription UI. Provider onboarding funnel ends at nothing. |
| A7 | **KYC tiers**: govt ID (incl. voter_id), full legal name match; Tier 1 = badge + trial | ✅ KYC submit w/ document types incl. `voter_id`; `GET /kyc/trust/:userId` | ✅ Real submission built (Phase 1). Need: surface tier/badge in provider UI + trust label during connect. |
| A8 | **Provider profile completeness** (skills, portfolio, availability, locations) | ✅ skills/portfolio/certifications/locations endpoints | ⚠️ Partial: services CRUD built; skills/portfolio/locations UI absent. |
| A9 | **Nigeria-first market** (₦, NIN, Port Harcourt, Flutterwave-invoiced subscriptions) | ⚠️ Backend plans/currency are config; payment gateways incl. flutterwave enum exist | ❌ App copy currently says "across Malawi", MWK, en-MW formatting. **Market decision needed.** |
| A10 | **NEARBY brand** — name, taglines ("FIND IT. BOOK IT. NEARBY."), palette Navy #111252 / Purple #4621BC / Lavender #EFEEFC, Inter | — | ❌ App is named SkillHub, uses a different palette, Inter not the product font. **Re-skin required.** |

## B. What's built and should be KEPT (docs-compatible)

1. **Booking lifecycle** — create/accept/start/complete/cancel/dispute + history. The T&C §7 explicitly describes these exact booking statuses and flows. Keep; the repositioned role is "structure for the agreed job", not payment collection. (Copy already fixed to stop implying escrow.)
2. **KYC real submission** — matches the docs' identity verification & keeps the withdrawal/trust gates honest.
3. **Honest wallet + payment-requests tracker** — T&C §10 permits wallet/payment facilitation; keep as-is (post-vision, secondary), all the Phase-1 honesty work stands.
4. **Provider services CRUD + availability toggle** — supports "services offered" on profiles. Keep.
5. **Auth core + role system + bookings UX** (role-aware tabs, pagination, real errors) — keep.
6. **Notifications center** — keep; add push (A5) rather than rebuild.

## C. What should be ADJUSTED

1. **Navigation prominence**: the app's home should become **discovery (nearby/map)** per Bolt-like model; bookings move to a secondary tab. Home screen currently = category grid + service feed (service-listing model).
2. **Provider onboarding funnel** becomes: phone → KYC (NIN/ID) → choose skill category → start subscription (trial) → go visible. Currently: email → profile → services → nothing.
3. **Search model**: text search of services becomes skill-category + distance search of *providers*.
4. **Wallet de-emphasis**: keep the tab (T&C-compatible), but the *pitch* on onboarding/onboarding copy says payments happen between client and provider; platform money = subscription only. Update onboarding copy to the docs' value hook: "Keep 100% of what your clients pay. Zero commissions."
5. **Brand re-theming** per guidelines (tokens exist in `constants/theme.ts` to swap): Navy navigation, Purple primary, Lavender soft surfaces, Inter font, 16px card radius, 48px controls, status colors always with text.
6. **Copy/units**: market-conditional (₦ vs MWK, NIN vs KYC wording, city/locality strings) — depends on the market decision (A9).

## D. What should be REMOVED / CUT from v1 (docs explicitly defer them)

1. **Chat tab + socket messaging UI** — docs list in-app messaging as a future feature; backend has no chat module; current chat is entirely mocked (deceptive). **Cut and hide.** (Replaces the previous "keep until backend exists" stance — the docs settle it.)
2. **Wallet-as-payment-story** — all "pay securely through your in-app wallet" positioning; subscription is the real revenue story. Wallet screens stay, but as a tool, not a marketing claim.
3. **Referrals, GDPR export UI, availability schedules UI, 2FA UI, social login** — all already cut in LAUNCH-PLAN; confirmed correct against the docs (futures list).
4. **Service-payment escrow marketing** — escrow copy removed already; keep implementation dormant but honest.

## E. Revised build order (feeds LAUNCH-PLAN)

Given submission target 2026-12-24, strict sequence — each is 3–6 days:

| Week | Build |
|---|---|
| Day 1–3 | **Phone auth** (A1) + **Chat cut** (D1) + **brand re-theme** (A10 basics: tokens, name) |
| Day 4–8 | **Nearby discovery**: expo-location + react-native-maps; provider list sorted by distance (`/providers/search`), provider cards (A2+A3), client location update |
| Day 9–12 | **Calling**: @react-native-agora + call screens wired to /calls (initiate/answer/end) + expo-notifications push for incoming calls (A4–A5) |
| Week 2 | **Subscriptions UI** (A6) + provider funnel (KYC tier → trial → visible) + provider profile completeness (A8) |
| Week 3 | Bookings de-emphasized but polished (secondary tab) + hardening + store assets |
| Week 4 | Submission + buffer |

Backend asks (unchanged from BACKEND-FIXES.md, now more important): the `/bookings` list 500, ServiceDto→provider enrichment (becomes *ProviderDto enrichment for cards*), push-token permanence, and confirmation that `GET /providers/search` accepts the skill+distance parameters as documented.

## F. Open decisions (owner)
1. **Market**: Nigeria (₦, NIN, Port Harcourt launch) vs current Malawi strings — affects currency display, verification wording, subscription pricing copy.
2. **Product name in the store**: "NEARBY" vs "SkillHub" (display name change is one app.json edit; package id `com.dilht11.SkillHub` can stay).
3. **Chat**: confirm the cut now that the docs settle it.
4. **Calls in v1**: full Agora build (docs-correct, heaviest) vs v1.0 launches with discovery+profile+booking and calls in the first update. (Docs want calls at launch; schedule says it must be built next week or it slips.)
