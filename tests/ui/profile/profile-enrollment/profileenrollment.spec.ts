import { faker } from "@faker-js/faker";
import { test as profileTest } from "../../../fixtures/profile.fixture";
import config from "../../../../utils/env";
import { ProfileEnrollmentPage } from "../../../pages/profile/profileenrollment.page";
import { UserConfigurationPage } from "../../../pages/configuration/userconfiguration.page";
import { ProfileData } from "../../../data/profile/profiledata";

/** Own time limit for creating and deleting the Wi-Fi network, separate from the test's. */
const WIFI_FIXTURE_TIMEOUT_MS = 60_000;

/**
 * A Wi-Fi network for the enrollment settings, deleted after the test even when
 * it fails. List it before the profile in the test's arguments: fixtures are torn
 * down in reverse order, so the profile that uses it is deleted first.
 */
const test = profileTest.extend<{ wifiNetwork: string }>({
  wifiNetwork: [
    async ({ page }, use) => {
      const wifiPage = new UserConfigurationPage(page);
      const name = `Auto wifi - ${faker.string.alphanumeric({ length: 5, casing: "lower" })}`;

      await page.goto(`${config.baseUrl}/dashboard`);
      await wifiPage.waitForSideMenu();
      await wifiPage.navigateToWifiNetworks();
      await wifiPage.createWifiNetwork(name);

      await use(name);

      try {
        await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
        await page.goto(`${config.baseUrl}/dashboard`);
        await wifiPage.waitForSideMenu();
        await wifiPage.navigateToWifiNetworks();
        await wifiPage.searchWifiByName(name);
        const row = page.getByRole("row", { name });
        const found = await row.waitFor({ timeout: 10_000 }).then(() => true, () => false);
        if (found) {
          await wifiPage.deleteWifiNetwork(name);
        }
      } catch (error) {
        console.warn(`Could not delete test Wi-Fi network "${name}":`, error);
      }
    },
    { timeout: WIFI_FIXTURE_TIMEOUT_MS },
  ],
});

test.describe.configure({ timeout: 60_000 });

test.describe("Profile Enrollment Settings", () => {
  let enrollmentPage: ProfileEnrollmentPage;

  // The fixtures sign in, create the Wi-Fi network and profile, and delete both after each test.
  test.beforeEach(async ({ page }) => {
    enrollmentPage = new ProfileEnrollmentPage(page);
  });

  test("configureSettingsAndRegenerateToken - should configure enrollment settings and regenerate token", {tag: [`@smoke`,`@regression`]}, async ({
    wifiNetwork,
    fmProfile,
  }) => {
    await fmProfile.open();
    await enrollmentPage.configureEnrollmentSettings({
      locale: ProfileData.enrollmentSettings.locales.afrikaans,
      timezone: ProfileData.enrollmentSettings.timezones.africaAbidjan,
      wifiNetwork,
      enableSystemApps: true,
      useMobileData: true,
      wifiHidden: true,
    });

    await enrollmentPage.verifyEnrollmentTokenVisible();

    await enrollmentPage.regenerateEnrollmentToken();
  });

  test("configureDefaultEnrollment - should configure enrollment with default settings", {tag:[`@smoke`, `@regression`]}, async ({
    wifiNetwork,
    fmProfile,
  }) => {
    await fmProfile.open();
    await enrollmentPage.configureEnrollmentSettings({
      locale: ProfileData.enrollmentSettings.locales.english,
      timezone: ProfileData.enrollmentSettings.timezones.utc,
      wifiNetwork,
    });

    await enrollmentPage.verifyEnrollmentTokenVisible();
  });
});
