// jest.config.js — SkillHub test suite (Expo SDK 58 / jest-expo preset)
// Test files live under __tests__/ mirroring the src/ layout.
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/setupTests.ts'],
  testMatch: ['<rootDir>/__tests__/**/*.test.ts?(x)'],
  clearMocks: true,
  // Keep test output readable — the src code logs heavily under __DEV__
  verbose: false,
  testTimeout: 15000,
};
