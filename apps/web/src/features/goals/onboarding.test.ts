import { beforeEach, describe, expect, it } from 'vitest';
import { WELCOME_PATH, onboardingRedirect, skipOnboarding } from './onboarding';

describe('onboardingRedirect', () => {
  beforeEach(() => sessionStorage.clear());

  it('sends someone who never assessed the wheel to the welcome screen', () => {
    expect(onboardingRedirect({ onboarded: false })).toBe(WELCOME_PATH);
  });

  it('lets through whoever is onboarded, or said "Later" in this session', () => {
    expect(onboardingRedirect({ onboarded: true })).toBeNull();
    skipOnboarding();
    expect(onboardingRedirect({ onboarded: false })).toBeNull();
  });
});
