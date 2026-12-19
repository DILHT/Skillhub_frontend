// src/utils/phone.ts
// Phone normalisation for NEARBY's launch markets: NIGERIA (+234) and
// MALAWI (+265). One rule set everywhere — register, login and OTP screens
// all normalise through here so the backend always stores the same shape
// it will later be looked up by.

export interface NormalizedPhone {
  /** Dialing code without + / trunk zeros (234 or 265) */
  countryCode: '234' | '265';
  /** ISO-ish country label for display */
  countryLabel: 'Nigeria' | 'Malawi';
  /** Local trunk form stored/compared exactly: 0803… (11) or 0991… (10) */
  local11or10: string;
  /** International form for display: +234 803 123 4567 */
  display: string;
}

// Nigeria: 11-digit local (0…), international prefix 234
// Malawi: 10-digit local (0…), international prefix 265
function fromLocal10(digits: string): NormalizedPhone | null {
  // Malawi mobile ranges: 07x/08x/09x (Airtel 0999/0995, TNM 088x…)
  if (digits.length !== 10 || !/^(07|08|09)\d{8}$/.test(digits)) return null;
  return {
    countryCode: '265',
    countryLabel: 'Malawi',
    local11or10: digits,
    display: `+265 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`,
  };
}

function fromLocal11(digits: string): NormalizedPhone | null {
  // Nigeria: 070x/080x/081x/090x/091x + 7 digits
  if (digits.length !== 11 || !/^(070|080|081|090|091)\d{8}$/.test(digits)) return null;
  return {
    countryCode: '234',
    countryLabel: 'Nigeria',
    local11or10: digits,
    display: `+234 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`,
  };
}

/**
 * Accepts 0803… (NG), 0991… (MW), +234…, +265…, 234…, 265… and formats with
 * spaces. Returns null for anything that isn't a valid Nigerian or Malawian
 * mobile number.
 */
export function normalizePhone(input: string): NormalizedPhone | null {
  let digits = input.replace(/\D/g, '');

  // International entry forms first (265/234 with or without leading +)
  if (digits.startsWith('265') && digits.length >= 12) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('234') && digits.length >= 13) digits = `0${digits.slice(3)}`;
  // A stray single/double leading zero beyond the trunk (00 265 → 265)
  while (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('265') && digits.length >= 12) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('234') && digits.length >= 13) digits = `0${digits.slice(3)}`;

  // Local forms — longest first so an 11-digit NG entry never parses as MW
  return fromLocal11(digits) ?? fromLocal10(digits);
}

/** Pretty display for a known-normalised phone string (OTP screens). */
export function formatPhoneDisplay(phone: string): string {
  const parsed = normalizePhone(phone);
  return parsed?.display ?? phone;
}
