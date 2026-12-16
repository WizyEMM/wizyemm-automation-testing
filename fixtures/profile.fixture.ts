import { Page, TestInfo } from "@playwright/test";
import { faker } from "@faker-js/faker";
import { test as base, expect } from "../tests/_base/jamfTest";
import config from "../utils/env";
import { ProfileManagementPage } from "../tests/profile/shared/profilemanagement.page";
import { ProfileForm } from "../components/profileForm.component";

/** A profile created for one test and deleted after it, even when the test fails. */
export type TestProfile = {
  name: string;
  /** Opens the profile's page (from anywhere in the app) and waits until its form has loaded. */
  open(): Promise<void>;
};

type ProfileFixtures = {
  fmProfile: TestProfile;
  copeProfile: TestProfile;
  byodProfile: TestProfile;
};

export const PROFILE_TYPES = {
  fm: "Fully managed",
  cope: "Company-owned with work profile",
  byod: "Personally owned with work profile",
} as const;

/**
 * "Auto installTypes - k3f9x": the test's short name plus a random id.
 * Starts with "Auto " (not "Automation - "), so cleanup can never match the
 * fixed search profiles. No regex characters: table rows are matched with a regex.
 */
export function buildTestProfileName(testInfo: TestInfo): string {
  const shortName = testInfo.title.split(" ")[0].replace(/[^A-Za-z0-9]/g, "");
  return `Auto ${shortName} - ${faker.string.alphanumeric({ length: 5, casing: "lower" })}`;
}

async function provideProfile(
  page: Page,
  type: keyof typeof PROFILE_TYPES,
  testInfo: TestInfo,
  use: (profile: TestProfile) => Promise<void>
): Promise<void> {
  const profiles = new ProfileManagementPage(page);
  const name = buildTestProfileName(testInfo);

  // Setup: create the profile.
  await page.goto(`${config.baseUrl}/dashboard`);
  await expect(page).toHaveURL(/dashboard/);
  await profiles.navigateToProfileManagement();
  await profiles.createProfile(name, PROFILE_TYPES[type]);

  await use({
    name,
    open: async () => {
      await profiles.navigateToProfileManagement();
      await profiles.searchProfile(name);
      // A change made before the profile finishes loading is reset by the form
      const loaded = new ProfileForm(page).waitForReload();
      await profiles.openProfile(name);
      await loaded;
    },
  });

  // Cleanup: runs after the test, pass or fail. A cleanup error is logged, not
  // reported as a test failure; the profile's "Auto " name makes it easy to spot.
  try {
    await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
    await page.goto(`${config.baseUrl}/dashboard`);
    await profiles.navigateToProfileManagement();
    await profiles.deleteAllProfilesWithName(name);
  } catch (error) {
    console.warn(`Could not delete test profile "${name}":`, error);
  }
}

/**
 * Own time limit for creating and deleting the profile, separate from the test's.
 * Otherwise a test that fails by timing out leaves no time for the cleanup, and
 * its profile stays on the instance.
 */
const PROFILE_FIXTURE_TIMEOUT_MS = 90_000;

export const test = base.extend<ProfileFixtures>({
  fmProfile: [
    async ({ page }, use, testInfo) => provideProfile(page, "fm", testInfo, use),
    { timeout: PROFILE_FIXTURE_TIMEOUT_MS },
  ],
  copeProfile: [
    async ({ page }, use, testInfo) => provideProfile(page, "cope", testInfo, use),
    { timeout: PROFILE_FIXTURE_TIMEOUT_MS },
  ],
  byodProfile: [
    async ({ page }, use, testInfo) => provideProfile(page, "byod", testInfo, use),
    { timeout: PROFILE_FIXTURE_TIMEOUT_MS },
  ],
});

export { expect };
