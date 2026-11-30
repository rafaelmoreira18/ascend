import type { Config } from 'jest';

/** End-to-end suite: boots the real application against the `ascend_test` database, one file at a time. */
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: '\\.e2e-spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json', diagnostics: false }] },
  globalSetup: '<rootDir>/support/global-setup.ts',
  testTimeout: 30_000,
  maxWorkers: 1,
  verbose: true,
};

export default config;
