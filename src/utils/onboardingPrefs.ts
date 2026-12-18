// src/utils/onboardingPrefs.ts
// Personalisation answers collected during onboarding. These feed the
// recommendation defaults: register screen pre-selects the role, discovery
// seeds its filters with the chosen categories, and providers start with
// their skill picker pre-filtered. Stored locally until backend preference
// endpoints exist (none do at the time of writing — verified).

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface OnboardingLocation {
  /** City / area label the user gave (e.g. "Port Harcourt, GRA") */
  label: string;
  /** Coordinates if the user consented to location access */
  latitude?: number;
  longitude?: number;
}

export interface OnboardingPrefs {
  /** Intent chosen on the role screen */
  role?: 'client' | 'provider' | 'both';
  /** Category ids picked on the interests screen (order = chosen order) */
  interestIds: string[];
  location?: OnboardingLocation;
}

const KEY_ROLE = 'onboarding:role';
const KEY_INTERESTS = 'onboarding:interests';
const KEY_LOCATION = 'onboarding:location';

export async function saveOnboardingPrefs(prefs: OnboardingPrefs): Promise<void> {
  const writes: Array<Promise<void>> = [];
  if (prefs.role) writes.push(AsyncStorage.setItem(KEY_ROLE, prefs.role));
  writes.push(AsyncStorage.setItem(KEY_INTERESTS, JSON.stringify(prefs.interestIds)));
  if (prefs.location) {
    writes.push(AsyncStorage.setItem(KEY_LOCATION, JSON.stringify(prefs.location)));
  }
  await Promise.all(writes);
}

export async function readOnboardingRole(): Promise<'client' | 'provider' | 'both' | undefined> {
  try {
    const v = await AsyncStorage.getItem(KEY_ROLE);
    return (v as OnboardingPrefs['role']) ?? undefined;
  } catch {
    return undefined;
  }
}

export async function readOnboardingPrefs(): Promise<OnboardingPrefs> {
  try {
    const [role, interests, location] = await Promise.all([
      AsyncStorage.getItem(KEY_ROLE),
      AsyncStorage.getItem(KEY_INTERESTS),
      AsyncStorage.getItem(KEY_LOCATION),
    ]);
    return {
      role: (role as OnboardingPrefs['role']) ?? undefined,
      interestIds: interests ? (JSON.parse(interests) as string[]) : [],
      location: location ? (JSON.parse(location) as OnboardingLocation) : undefined,
    };
  } catch {
    return { interestIds: [] };
  }
}
