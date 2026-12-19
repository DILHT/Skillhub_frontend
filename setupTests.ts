// setupTests.ts — global test setup, loaded after the jest environment.
//
// 1. __DEV__ must be truthy: the src code gates console logging on it.
// 2. AsyncStorage is mocked everywhere (zustand persist, query persister,
//    utils/storage all reach for it).
// 3. jest-expo polyfills a ReadableStream that CRASHES when axios evaluates
//    its fetch adapter at module load (axios probes `new ReadableStream()` +
//    `body.cancel()`; the Expo polyfill throws "Cannot cancel a stream that
//    already has a reader"). Dropping it before axios loads makes axios fall
//    back to the http adapter — every test drives its own mock adapter anyway.
// 4. A dead-network adapter is installed on the GLOBAL axios defaults as a
//    safety net: any HTTP call that escapes the per-test mock adapter fails
//    the test instead of hitting the real API. (Done via require() AFTER the
//    polyfill removal — static imports get hoisted above the delete.)
// 5. Quiet the [AUTH]/[API] console noise the src emits under __DEV__.

(globalThis as any).__DEV__ = (globalThis as any).__DEV__ ?? true;

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Must happen before the first `require('axios')` in this worker.
try {
  delete (globalThis as any).ReadableStream;
} catch {
  // environment without the polyfill — nothing to do
}

// Safety net — real network must never be touched from a test.
const axios = require('axios');
axios.defaults.adapter = () =>
  Promise.reject(
    Object.assign(new Error('REAL NETWORK BLOCKED IN TESTS'), { isBlockedAdapter: true })
  );

// Silence src logging (test output stays readable)
jest.spyOn(console, 'info').mockImplementation(() => {});
jest.spyOn(console, 'warn').mockImplementation(() => {});
// Keep console.error visible so genuine test failures surface.

export {}; // this file is a module
