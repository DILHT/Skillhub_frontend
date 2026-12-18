# Backend fixes needed (for the backend partner)

Two production issues found by the frontend team, with exact fixes. Both live
in `src/` of the skillhub-backend repo. The deployed instance (Render:
skillhub-backend-3pqd) is newer than this local source, so re-check the
current repo before applying.

## 1. `GET /bookings/provider/incoming` (and `/bookings/my`) 500s

Reproduced 2026-12-03 and earlier (reported 2026-11-26): the list returns
500 "An unexpected error occurred" while `GET /bookings/:id` for a single
booking works. Root cause is almost certainly a booking row with a NULL
`scheduled_at`:

- `infrastructure/persistence/repositories/booking.repository.ts`
  `mapToDomain()` does `new Date(data.scheduled_at)` — on NULL that is an
  **Invalid Date**, no error.
- `application/bookings/mappers/booking.mapper.ts` `toDto()` then calls
  `booking.getScheduledAt().toISOString()` → **RangeError → 500** on every
  list page that contains the poisoned row (and `/bookings/my` too, since
  `findAll` feeds both). Render logs should show the RangeError stack at
  booking.mapper.ts:~19 to confirm.

Recommended fix (belt and braces):

1. In `booking.repository.ts` `mapToDomain()`, coerce safely:
   ```ts
   new Date(data.scheduled_at ?? 0),           // or skip/flag the row
   ```
2. In `booking.mapper.ts` `toDto()`, guard serialization:
   ```ts
   const scheduledDate = booking.getScheduledAt();
   ...
   scheduledAt: scheduledDate && !isNaN(scheduledDate.getTime())
     ? scheduledDate.toISOString()
     : new Date(booking.getCreatedAt()).toISOString(), // never poison the list
   ```
3. DB hygiene: find and repair the row(s)
   ```sql
   SELECT id, status, created_at FROM bookings WHERE scheduled_at IS NULL;
   UPDATE bookings SET scheduled_at = created_at WHERE scheduled_at IS NULL;
   ```
   and add `NOT NULL DEFAULT now()` (or an app-level check) on `scheduled_at`
   so it can't happen again.

Until this deploys, the app shows the real "Server error" message but the
list stays broken — this is the single highest-priority backend item for
launch because it blocks both booking tabs.

## 2. Service cards can't show real provider data

`ServiceDto` (application/services/dto/service.dto.ts) carries `providerId`
only. The frontend therefore shows no name/rating on Home / Search /
provider listings, which tanks marketplace trust. Please embed a provider
summary in every service response (list + single), e.g.:

```ts
@ApiPropertyOptional()
providerSummary?: {
  providerProfileId: string;
  fullName: string;        // from the provider's user profile
  avatarUrl: string | null;
  averageRating: number;
  totalReviews: number;
  badgeVerified: boolean;
  isAvailableNow: boolean;
};
```

The frontend already prefers these fields when present
(src/service/serviceService.ts transformService reads `providerName`,
`provider.*`). Optionally also expose the provider's public availability.

## 3. Confirmations requested (no code)

- Deposit/withdrawal admin-approval SLA — the app now tells users that
  top-ups "await approval"; a realistic phrase ("usually within X hours")
  would make the UX honest and calm.
- Repo/deploy sync: the deployed instance has endpoints (`POST
  /auth/register/resend-otp`, `POST/DELETE /notifications/me/push-token`)
  that don't exist in the local source checkout. Please make sure they're
  on the permanent branch so they don't disappear on the next backend
  refactor/revert.
