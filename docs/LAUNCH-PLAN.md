# SkillHub Launch Plan — Google Play by end of December 2026

> **CRITICAL UPDATE 2026-12-03 (evening):** the four NEARBY PDFs in `docs/` define the intended product (phone-first, map discovery, in-app calling, provider subscriptions, 0% commission). Read `docs/PRODUCT-GAP.md` FIRST — it supersedes the sequence below pending owner decisions (market, name, chat cut, calls-in-v1). Phase 1 wallet/KYC/deletion items are built and remain valid regardless.

> **Status 2026-12-03 (end of day):** Phase 1 code is BUILT (see checklist below) — chat tab intentionally KEPT per owner decision, pending the backend chat module. Pending owner inputs: commit approval, privacy-policy hosting, store assets, backend partner asks (ServiceDto provider fields, deposit-approval SLA).

## Phase 1 execution status (built this session)
- [x] Deposit honest pending-state UX + PaymentRequestsScreen (GET /wallets/me/payment-requests + cancel)
- [x] Withdrawal flow (WithdrawScreen: KYC gate → amount/method/bank details → POST /wallets/me/withdrawal)
- [x] KYC real submission (multipart POST /kyc/submit, GET /kyc/status drives Withdrawal gate + screen state)
- [x] Real delete-account (request+OTP confirm flow, DeleteAccountScreen; fake export row removed)
- [x] Booking date UTC+2 fix + total price preview before confirm
- [x] Avatar picker disabled honestly; verify-email banner now really resends the code
- [x] Ghost-provider mitigation (no fake names/ratings; neutral fallback) + starting_from pricing label
- [x] "Edit Service" dead-end alert → live Provider form navigation; BookingConfirm "held in escrow" copy fixed; onboarding escrow claim reworded
- [ ] (stays from Phase 0, owner-approved tasks) commit + push tree; square icon; dead env removal; socket fallback fix

Today: 2026-12-03. Submission target: **2026-12-24** (leaves review buffer; Play reviews for new apps currently take days, not hours). Companion doc: `docs/AUDIT.md` (full findings with file:line).

Governing principle: **ship a truthful, working marketplace, not the full API surface.** Anything that lies to users (money moved, people contacted, verification done) is either fixed to be true or removed from the UI. Everything else waits for v1.x.

## Owner decisions required before week 1 starts
1. **Chat: CUT or BUILD?** Plan assumes CUT (hide the tab entirely; no messaging buttons anywhere). Building chat needs a backend REST module + socket gateway — not feasible inside the deadline. If the backend partner can commit to it in week 1, swap in the chat task from the "later" column.
2. **Deposits: honest-but-manual.** Backend credits wallets only when an ADMIN approves each deposit request. Plan ships a truthful "Pending approval" UX + request tracker. Real PayChangu redirect flow is v1.x.
3. **Phone auth: cut for launch** (fast-follow v1.1) — backend support is ready, it's a signup-funnel win but ~4-5 days of frontend work we can't afford now.

---

## Phase 0 — Day 1 (2026-12-04): stabilize the line we build on
| # | Task | Why first |
|---|---|---|
| 0.1 | Commit + push the whole `upgrade-expo-sdk-58` tree (14 modified files + PromptModal) and merge to main | EAS builds from Git — an uncommitted tree means a build today ships SDK 54 config |
| 0.2 | Fix icon/splash assets to square 1024×1024 (icon.png currently 1046×863); produce 512×512 icon + 1024×500 feature graphic while at it | Hard build/listing blocker |
| 0.3 | Remove `EXPO_PUBLIC_DEV_BYPASS_AUTH` from .env; fix socketService `localhost:3000` fallback (derive from API URL host:port); `eas env:push` EXPO_PUBLIC_API_URL | Silent prod failures |
| 0.4 | Remove dead code: commented RootNavigator duplicate (navigation/index.tsx:1-41); decide LoginScreen "DEV ONLY" buttons (keep gated, they're harmless — or extract to dev-only module) | Hygiene |
| 0.5 | Delete/mock-proof the Chat feature: hide ChatTab from AppNavigator + FloatingTabBar; chat screens stay in repo but unreachable | Deceptive in production |

## Phase 1 — Week 1 (Dec 4–10): launch blockers (truth + money integrity)
1. **Deposit honesty** — TopUpScreen: on submit, capture the returned PaymentRequestDto, show a "pending admin approval" screen; add a "Payment requests" section (GET /wallets/me/payment-requests with cancel for pending ones). Remove "added to your wallet" success claim. Balance must only repaint from GET /wallets/me.
2. **KYC real** — wire POST /kyc/submit (image pick → upload per backend DTO — read the DTO first) + GET /kyc/status drives the WalletScreen withdraw gate (locked until verified, with real status display).
3. **Withdrawal flow** — POST /wallets/me/withdrawal with amount + gateway + bankDetails (read InitiateWithdrawalRequest), shown as pending in the same payment-requests tracker.
4. **Delete account for real** — POST /auth/account/delete/request {password} → OTP in email → POST /auth/account/delete {deletionToken, confirmationCode}. Replaces the fake Alert (SettingsScreen.tsx:31-46). Remove the fake "Export data" alert entirely (cut GDPR export UI from v1).
5. **Booking date fix** — the UTC+2 off-by-one (BookingScreen.tsx:114 + dateHelpers.ts:22-29). Date math must be local-calendar based, and chosen time is stored as UTC-naive (current round-trip convention) — keep consistent.
6. **Total price preview** — BookingScreen shows the computed total (price × hours for hourly pricing) before the confirm button.
7. **Avatar** — either wire the actual upload path (verify backend supports it — PUT /auth/profile takes an `avatar` but there may be no file upload endpoint; if none, remove the avatar picker instead of accepting changes that vanish) + **remove the "Verify your email" no-op Send button**.
8. **Emit the "ghost provider" fix ticket to the backend partner** — ServiceDto must embed provider name/rating/verified (or add an include param). Frontend mitigation meanwhile: stop rendering defaults that look real (show nothing rather than fake data) — serviceService.transformService.ts:57-98.

## Phase 2 — Week 2 (Dec 11–17): UX majors + push
1. **Push notifications** — add expo-notifications, register token on login/foreground (POST /notifications/me/push-token {token}), remove on logout (DELETE). New store build required — do this before final hardening so the build is tested.
2. **Pagination completion** — wallet transactions + notifications get infinite scroll (same pattern as booking lists).
3. **Notification tap → deep link** to the booking/payment screen it references.
4. **Tab-bar badges** — unread notifications badge on FloatingTabBar (chat badge n/a once cut).
5. **Error-copy completion** — surface backend messages in ProviderServiceFormScreen, ProviderAvailabilityScreen; add PTR to Category/Search lists; offline guards on auth mutations; ProviderProfile/BookingConfirm retry states.
6. **Touch targets** — SearchScreen back/clear, ChatInput (kept for later but fix sizes anyway), OTP resend, register checkbox row (≥44px).
7. **KYC trust display** — GET /kyc/trust/{userId} shown on provider profile / before booking (backend description says it exists for that purpose).
8. **Per-booking escrow view** — GET /wallets/escrow/booking/{bookingId} displayed on BookingDetail when an escrow exists (held/released/refunded).

## Phase 3 — Week 3 (Dec 18–21): hardening + store prep
1. **Two-role device test matrix** (client account + provider account): every flow in AUDIT §2 marked PASS must be re-run on a real device; book with both accounts, verify notification on provider side, deposit honesty states, withdrawal request, KYC, cancel/dispute paths. Log results in `docs/TEST-MATRIX.md`.
2. **Store listing** — app name, 30-char description, full description, screenshots (min 2, from device), feature graphic, 512×512 icon. Data safety: email/name/photos, KYC docs, wallet financial data; no location; no ads; 18+ target audience.
3. **Privacy policy + terms hosted** (required by the register checkbox and Play Console).
4. **Cleanup sweep** — remove remaining debug noise, verify no MOCK references reachable in prod build, run `eas build -p android --profile preview` test APK → install on device.
5. **Backend asks to the partner (parallel, not blocking):** (a) ServiceDto provider fields, (b) confirm admin approval SLA for deposits during launch (UX shows "within 24h" if true), (c) keep deployed-only endpoints (resend-otp, push-token) in the repo permanently.

## Phase 4 — Week 4 (Dec 22–24): submission + buffer
- `eas build -p android --profile production` → AAB → upload to Play Console closed track → production release after smoke test.
- Freeze feature code during review; keep bugfix-only patches ready.

## Cut from v1 (documented absence, fast-follow candidates)
- Chat (until backend module exists) · social login (backend 501) · 2FA UI · phone auth (v1.1) · weekly availability schedules (backend supports, frontend shows binary toggle only — already not exposed) · GDPR export UI · referrals UI · block/report user UI · live GPS location · video/voice calls (Agora endpoints exist; no UI, no lib — ensure no call buttons render) · dark-mode OS-follow fix (keep manual toggle) · map-based browsing (backend map settings endpoint is for an SDK we don't use yet).
- Every cut must hide its UI affordance, not leave a dead button. Audit each before final build.

## Definition of done (per task)
- Works against the live API with the exact backend DTO (read DTO first, never guess).
- Loading/empty/error states present; mutation errors show the backend's real message.
- No new tsc errors; pre-existing branch errors don't grow.
- Device-verified in the TEST-MATRIX before the final build.

## Risks
| Risk | Mitigation |
|---|---|
| Play review rejects for fake/missing features flagged by testers | All deceptive UI removed week 1; data deletion real before submission |
| Admin deposit approval SLA unknown → users think app steals money | Pending-state UX + copy that sets expectations; confirm SLA with backend partner |
| 2FA user logs in → broken session | Low-frequency edge; fix login handler to show "Enter 2FA code" flow or reject 2FA accounts cleanly with clear copy — decide in week 2 (read Verify2FALoginRequest) |
| Render cold-start 30s+ on first open | Splash/loading copy "Connecting…" on first query; keep timeouts generous |
| Backend reverts lose deployed-only endpoints (resend-otp, push-token) | Backend partner confirms repo sync; frontend fails soft with retry |
| Token plaintext in AsyncStorage | Accepted for v1; document in privacy policy; move to expo-secure-store in v1.1 |

## Parallel non-frontend tasks (owner)
- Host privacy policy / terms URLs.
- Create Play Console account + fill declarations (needed before the production review).
- Prepare store copy + screenshots (week 3 device session).
- Backend partner: ServiceDto enrichment, deposit SLA, repo/deploy sync.
