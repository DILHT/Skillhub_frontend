# SkillHub Frontend Audit — 2026-12-03

Method: three parallel deep scans (endpoint inventory vs backend source + live swagger, screen-by-screen UX/state sweep, Play Store readiness), cross-checked against the booking integration completed 2026-12-03 and project memory. All file references are relative to the app repo unless prefixed `backend:`. The booking system (all 12 client/provider endpoints) was verified against backend DTOs the same day and is the reference pattern for the rest of this work.

Deployed backend: `https://skillhub-backend-3pqd.onrender.com/api/v1` — note: deployed swagger is NEWER than the local backend source (deploy has `POST /auth/register/resend-otp` and `POST/DELETE /notifications/me/push-token`; local source lacks them). When in doubt, the LIVE swagger is truth.

---

## 1. Endpoint matrix (frontend status vs backend)

Legend: WIRED ✓ · SHALLOW (endpoint right, drops/misrepresents data) ~ · MOCKED ✕ · NOT-WIRED (unused) −

### Auth (authService.ts)
| Endpoint | Status | Finding |
|---|---|---|
| POST /auth/register/email | WIRED | registerStep1 sends acceptedTerms/acceptedPrivacy — matches RegisterByEmailRequest |
| POST /auth/verify/email/otp | WIRED | correct live path (legacy /auth/register/verify-email in local source is dead code) |
| POST /auth/register/resend-otp | WIRED | matches live swagger only (absent from local backend tree — a backend revert would 404 the resend button) |
| POST /auth/login/email | WIRED→SHALLOW | 2FA response `{requiresTwoFactor, sessionId}` ignored — a 2FA user's login produces a null user + tokenless session. useAuth.ts:37-59 |
| POST /auth/token/refresh | WIRED (dup) | authService.refreshToken is dead code; api.ts duplicates it inline |
| POST /auth/password/forgot, /auth/password/reset | WIRED | exact DTO match |
| GET+PUT /auth/profile | WIRED | PUT sends only firstName/lastName/bio — **avatar never sent** (EditProfileScreen.tsx:62-76) |
| PUT /users/me/role | WIRED | role upgrade flow |
| POST /auth/account/delete/request, /auth/account/delete | − | **Settings "Delete account" is a fake Alert that sends nothing** (SettingsScreen.tsx:31-46) |
| Phone auth (register/phone, login/phone) | − | Fully built backend-side, zero frontend surface. Social logins throw 501 backend-side. 2FA UI absent. Sessions/deactivation unused. |

### Wallet (walletService.ts, WalletScreen/TopUpScreen)
| Endpoint | Status | Finding |
|---|---|---|
| GET /wallets/me | WIRED | WalletDto fields all map |
| GET /wallets/me/transactions | SHALLOW | single `{limit:50}` — no offset paging, no filters; ledger truncates at 50 |
| POST /wallets/me/deposit | SHALLOW ⚠ | Backend only creates a **PENDING PaymentRequest awaiting admin approval** — balance is NOT credited. walletService.topUp discards the PaymentRequestDto and always returns success; TopUpScreen says "MWK X added to your wallet". Users will believe money moved when it didn't (walletService.ts:89-100, TopUpScreen.tsx:53-60) |
| POST /wallets/me/withdrawal | − | Providers have **no payout path** (InitiateWithdrawalRequest {amount, gateway, bankDetails?}) |
| GET /wallets/me/payment-requests (+cancel) | − | No visibility of pending deposits/withdrawals anywhere |
| GET /wallets/escrow/booking/{id} | − | EscrowDto exists; per-booking escrow state (held/released/refunded/disputed) never shown — only aggregate escrowBalance |

### Notifications (notificationService.ts)
| Endpoint | Status | Finding |
|---|---|---|
| GET /notifications/me | WIRED (shallow) | limit 50 only, no offset/status filter |
| unread-count, {id}/read, read-all | WIRED | 60s foreground poll |
| POST /notifications/me/push-token | − ⚠ | Backend (live) accepts device tokens; frontend has **zero push infrastructure** (no expo-notifications). Providers only learn of bookings if app is open |
| GET/PATCH preferences, DELETE {id} | − | Settings toggles are cosmetic local state (SettingsScreen.tsx:26-27, 92-98) |

### Services browse (serviceService.ts)
| Endpoint | Status | Finding |
|---|---|---|
| GET /skill-categories, GET /services | WIRED | correct ServiceFilterQuery params (query/categoryId/min/max/paging) |
| GET /services/{id} | SHALLOW ⚠ | transformService reads fields ServiceDto doesn't have (providerName, avgRating…). **Every listing shows ghost provider "SkillHub Provider", rating 0, unverified** (serviceService.ts:57-98) |
| GET /services/provider/{providerId} | WIRED | same missing-provider-data risk on ProviderProfileScreen's inline transform |
| pricingType 'starting_from' | SHALLOW | mis-mapped to 'fixed'; price falls back to 0 |

### Chat (chatService.ts + socketService.ts) — cut candidate
- `chatService.ts:14` hardcodes `IS_MOCK = true` → **mock conversations serve in production builds** (fake unread badge, fake online dots, fake typing).
- Backend has **zero** chat/conversation REST endpoints and **zero** chat gateway (only a /location websocket). `socketService` connects to the root namespace vacuously; every emitted event (`message:send`, `typing:*`, `room:join`) goes nowhere. Messages a user sends are optimistically added and stay `'sending'` forever (useChat.ts:174-198).
- No entry point anywhere to *start* a chat (startConversation is dead code).

### Booking (bookingService/providerService + 4 booking screens) — REFERENCE, DONE
All 12 client/provider endpoints wired 2026-12-03: server-paginated lists with status filters, real cancel/decline reasons, quoted-price prompt for negotiable accepts, GET /bookings/:id detail, history timeline, PromptModal, real error surfacing, cross-tab navigation. Admin endpoints intentionally out of scope.

### Mock leaks into production
- **chatService — hardcoded, ships fake data** (chatService.ts:14)
- notificationService/walletService have inline MOCK arrays behind env gates (inert, USE_MOCK=false)
- LoginScreen imports MOCK users + "DEV ONLY" bypass buttons in the bundle, env-gated (LoginScreen.tsx:29, 81-84, 215-238)

### KYC (KYCScreen.tsx) — theatre
"Submitted for Verification — within 24 hours" fires after a `setTimeout`; no upload happens (backend HAS POST /kyc/submit + GET /kyc/status + GET /kyc/trust/{userId}). Withdraw is gated on this fake verification → **the gate can never open** (WalletScreen.tsx:161-167).

---

## 2. Critical-flow walkthroughs

| Flow | Verdict | Broken step |
|---|---|---|
| Register → OTP → login | PASS | solid; OTP autofill hint missing (minor) |
| Login edge cases (403 unverified → OTP, wrong password, refresh) | PASS | 2FA login path breaks session creation (gap #7) |
| Browse → detail → book → confirm | PARTIAL | no total price before confirm; UTC+2 off-by-one on date picker (BookingScreen.tsx:114); "held in escrow" copy without escrow step |
| Book → provider accept → start → complete | PASS | (verified 2026-12-03) |
| Cancel with reason, dispute, history | PASS | (verified) |
| Role upgrade client→both | PASS | |
| Provider create/edit/toggle service | PASS | generic error copy drops backend text (ProviderServiceFormScreen.tsx:158, 173); "Edit Service" from public detail = "coming soon" dead end (ServiceDetailScreen.tsx:258-267) |
| Provider availability | PARTIAL | binary isAvailableNow only; toggles fail silently (haptic-only) |
| Wallet: view → deposit → withdrawal | BROKEN | deposit lies about success; withdrawal doesn't exist; both lists truncated at 50 |
| Escrow per booking | BROKEN | endpoint exists, never shown |
| Chat | BROKEN | 100% fake; cannot message anyone; sends swallowed |
| KYC | BROKEN | fake submit; gates a withdrawal that can't open |
| Notifications | PARTIAL | real read paths; no push; no deep-link on tap; cosmetic preferences |
| Delete account / export data | BROKEN | fake confirmations — data-deletion claims are Play/privacy risk |
| Avatar/profile update | PARTIAL | avatar silently never uploaded |

---

## 3. UX defect register

### Blockers (deceive users or break core promises)
1. Chat fakes people in production + swallows sends — chatService.ts:14, useChat.ts:187-198
2. Top-up claims money added without payment/approval — walletService.ts:89-100, TopUpScreen.tsx:53-60
3. KYC fake submission gates withdrawal forever — KYCScreen.tsx:101-116, WalletScreen.tsx:161-167
4. Fake delete-account / data-export confirmations — SettingsScreen.tsx:31-46, 162
5. Booking date UTC+2 off-by-one (today→yesterday) — BookingScreen.tsx:114, dateHelpers.ts:22-29
6. Avatar change accepted but never uploaded — EditProfileScreen.tsx:62-85
7. "Verify your email" Send action is a no-op — ProfileScreen.tsx:69-79

### Major
- No total price preview before confirming a booking (BookingScreen.tsx:172-298)
- "Held in escrow" copy + onboarding "escrow protection" claim with no escrow flow (BookingConfirmScreen.tsx:97-99, OnboardingScreen.tsx:32)
- Chat tab reachable but useless; no messaging entry point by design
- No tab-bar badges anywhere (unread chat/notifications invisible; FloatingTabBar.tsx:137-167)
- Withdrawal is a dead-end alert; no payment-request tracking
- Transactions/notifications capped at 50, no load-more
- Notification tap doesn't navigate to its booking/payment (NotificationsScreen.tsx:50-53)
- Provider forms discard backend errors; availability toggle fails silently
- Terms/Privacy links are dead text (RegisterScreen.tsx:226-229) and no policy exists at all
- No PTR on Category/Search; no offline guards on auth mutations; ProviderProfile/BookingConfirm error states without retry
- Service card ghost-provider data (rating 0, fake name) — trust problem on the main marketplace surface

### Minor (grouped)
- Dark mode: Settings "Follow system" inert (app.json locks light); ErrorBoundary light-only
- Sub-44px targets: SearchScreen back/clear (~30/18px), ChatRoom back ~26px, ChatInput 36px, OTP resend text
- Copy: "reset link" vs actual 6-digit code (SettingsScreen.tsx:50-52); thin empty states; hardcoded "v1.0.0" (SettingsScreen.tsx:186)
- OfflineBanner overlaps 60px of content (OfflineBanner.tsx:45-58); OTPScreen lacks ScrollView + oneTimeCode
- Dead code: navigation/index.tsx:1-41 commented duplicate, DEAD env `EXPO_PUBLIC_DEV_BYPASS_AUTH=true`, socketService localhost:3000 fallback (silent chat failure if env missing)

---

## 4. Play Store gate

| Gate | Status |
|---|---|
| android package (com.dilht11.SkillHub), AAB via EAS, autoIncrement versionCode, signing | READY |
| Working tree committed before EAS build | **MISSING** — 14 modified + 1 untracked file; EAS builds from Git archive |
| Square 1024×1024 app icon | **MISSING** — icon.png is 1046×863 (same frame as splash.png/logo.jpg) |
| Privacy policy + terms (hosted URL) | **MISSING** — register screen promises them |
| Play Console declarations (data safety incl. financial data + KYC docs; content rating; 18+ target) | MISSING |
| Store listing (texts, screenshots, 1024×500 feature graphic, 512×512 icon) | MISSING |
| eas.submit config | PARTIAL (empty `{}` — manual AAB upload or add service account) |
| EAS env (`EXPO_PUBLIC_API_URL` on build server) | MISSING — fallbacks exist but socket's is `localhost:3000` |
| Native permissions | OK (image-picker defaults only; no location/push declared) |
| Token storage | RISK — plaintext AsyncStorage, no expo-secure-store |
| Dead env flag `EXPO_PUBLIC_DEV_BYPASS_AUTH=true` | REMOVE from .env |

---

## 5. Strategic decision points (owner needed)

1. **Chat** — backend has nothing. Recommendation: CUT from v1 (hide the tab) and expose contact via booking context later. Building chat RE+gateway in <3 weeks is a project-killer.
2. **Deposit flow** — backend design requires ADMIN approval of every deposit. Recommendation: ship honest UX (pending state + payment-request list) rather than fake success; real gateway integration can follow.
3. **Phone auth** — backend fully supports it; Malawi market is phone-first. Recommendation: cut for launch deadline, fast-follow v1.1.
4. **Push notifications** — live backend accepts tokens; needs expo-notifications + a store build. Recommendation: include in Week 2→3 (high value: providers get booking requests).
5. **Service-card provider data** — ServiceDto lacks provider info; either backend enriches the DTO (best) or frontend fetches provider profiles opportunistically (worse). Escalate to backend partner either way.
