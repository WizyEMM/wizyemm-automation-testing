import { test as profileTest } from "../../../fixtures/profile.fixture";
import config from "../../../utils/env";
import { IntegrationPage } from "../shared/profileintegrations.page";
import { IntegrationTestData } from "../shared/profiledata";

/** Own time limit for switching the OEM integrations on and off, separate from the test's. */
const OEM_FIXTURE_TIMEOUT_MS = 60_000;

/**
 * Shows the OEM tabs (Zebra, Datalogic, Honeywell...) in profiles during the test,
 * and hides them again after it, even when it fails. List it before the profile
 * in the test's arguments so it is set up first and switched off last.
 */
const test = profileTest.extend<{ oemIntegrations: void }>({
  oemIntegrations: [
    async ({ page }, use) => {
      const integrationPage = new IntegrationPage(page);
      await page.goto(`${config.baseUrl}/dashboard`);
      await integrationPage.toggleAllOEMIntegrations(true);

      await use();

      try {
        await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
        await page.goto(`${config.baseUrl}/dashboard`);
        await integrationPage.toggleAllOEMIntegrations(false);
      } catch (error) {
        console.warn("Could not switch the OEM integrations off:", error);
      }
    },
    { timeout: OEM_FIXTURE_TIMEOUT_MS },
  ],
});

test.describe.configure({ timeout: 60_000 });

test.describe("Profile OEM Integrations", () => {
  let integrationPage: IntegrationPage;

  // The fixtures sign in, switch the OEM integrations on, create the profile,
  // and undo both after each test.
  test.beforeEach(async ({ page }) => {
    integrationPage = new IntegrationPage(page);
  });

  test("zebraIntegration - Configure and test Bluetooth settings", {tag: [`@smoke`, `@regression`]}, async ({ oemIntegrations, fmProfile }) => {
    await fmProfile.open();
    await integrationPage.navigateToTab("Zebra");
    await integrationPage.resetConfiguration();
    await integrationPage.saveConfiguration();
    await integrationPage.waitForUpdateSuccess();

    await integrationPage.openZebraStep();
    await integrationPage.searchForSetting(
      IntegrationTestData.searchTerms.bluetooth
    );

    await integrationPage.verifyZebraSettingVisible(
      IntegrationTestData.zebraSettings.bluetoothConfiguration
    );

    await integrationPage.submitZebraConfiguration();
  });

  test("datalogicIntegration - Toggle Bluetooth radio", {tag: [`@regression`]}, async ({ oemIntegrations, fmProfile }) => {
    await fmProfile.open();
    await integrationPage.navigateToTab("Datalogic");
    await integrationPage.resetConfiguration();
    await integrationPage.saveConfiguration();
    await integrationPage.waitForUpdateSuccess();

    await integrationPage.searchForSetting(
      IntegrationTestData.searchTerms.bluetooth
    );
    await integrationPage.toggleDatalogicBluetoothRadio();
    await integrationPage.searchForSetting(
      IntegrationTestData.searchTerms.bluetooth
    );
    await integrationPage.resetDatalogicBluetooth();
    await integrationPage.clearSearch();
    await integrationPage.saveConfiguration();
    await integrationPage.waitForUpdateSuccess();
  });

  test("honeywellIntegration - Configure Bluetooth restrictions", {tag: [`@regression`]}, async ({ oemIntegrations, fmProfile }) => {
    await fmProfile.open();
    await integrationPage.navigateToTab("Honeywell");
    await integrationPage.resetConfiguration();
    await integrationPage.saveConfiguration();
    await integrationPage.waitForUpdateSuccess();

    await integrationPage.searchForSetting(
      IntegrationTestData.searchTerms.bluetooth
    );
    await integrationPage.setHoneywellBluetoothToEnable();

    await integrationPage.saveDatalogicSetting();
    await integrationPage.waitForUpdateSuccess();

    await integrationPage.searchForSetting(
      IntegrationTestData.searchTerms.bluetooth
    );
    await integrationPage.resetHoneywellRestrictions();
    await integrationPage.saveDatalogicSetting();
    await integrationPage.waitForUpdateSuccess();
  });
});
