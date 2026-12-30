import { faker } from "@faker-js/faker";
import { test as base, expect } from "../../fixtures/jamfTest";
import config from "../../../utils/env";
import { fleetManagementPage } from "../../pages/fleet/fleet.page";
import {
  applicationLogsData,
  geolocationData,
  geofencingData,
} from "../../data/fleet/fleetdata";

/** Own time limit for each cleanup, so a test that times out still deletes what it made. */
const CLEANUP_FIXTURE_TIMEOUT_MS = 60_000;

const shortId = () => faker.string.alphanumeric({ length: 5, casing: "lower" });

/**
 * geolocation needs a Wi-Fi network and a label linked to it. Each gets a unique
 * "Auto ..." name and is deleted after the test, pass or fail: label first, then Wi-Fi.
 */
const test = base.extend<{ wifiNetwork: string; deviceLabel: string }>({
  wifiNetwork: [
    async ({ page }, use) => {
      const fleetPage = new fleetManagementPage(page);
      const name = `Auto wifi - ${shortId()}`;

      await page.goto(`${config.baseUrl}/dashboard`);
      await fleetPage.createWiFiNetwork(name);

      await use(name);

      try {
        await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
        await page.goto(`${config.baseUrl}/dashboard`);
        await fleetPage.deleteWiFiNetworkIfExists(name);
      } catch (error) {
        console.warn(`Could not delete test Wi-Fi network "${name}":`, error);
      }
    },
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],

  deviceLabel: [
    async ({ page, wifiNetwork }, use) => {
      const fleetPage = new fleetManagementPage(page);
      const name = `Auto label - ${shortId()}`;

      await page.goto(`${config.baseUrl}/dashboard`);
      await fleetPage.createLabel(name, wifiNetwork);

      await use(name);

      try {
        await page.keyboard.press("Escape");
        await page.goto(`${config.baseUrl}/dashboard`);
        await fleetPage.deleteLabelIfExists(name);
      } catch (error) {
        console.warn(`Could not delete test label "${name}":`, error);
      }
    },
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],
});

test.describe.configure({ timeout: 60_000 });

test.beforeEach(async ({ page }) => {
  // Navigate to dashboard to trigger auth from storageState
  await page.goto(`${config.baseUrl}/dashboard`);
  await expect(page).toHaveURL(/dashboard/);
});

test.describe("Fleet Management", () => {
  test("refreshAndSort - Application Logs sorting and filtering", {tag: ["@smoke", "@regression"]}, async ({
    page,
  }) => {
    const fleetPage = new fleetManagementPage(page);

    await fleetPage.navigateToApplicationLogs();

    await page.getByRole("button", { name: "Refresh" }).click();
    await fleetPage.sortApplicationLogsColumns(applicationLogsData.sortColumns);

    await fleetPage.applyApplicationLogFilters(
      applicationLogsData.filterSequence
    );
  });

  test("geolocation - Search and label selection", {tag: [`@smoke`, `@regression`]}, async ({ page, deviceLabel }) => {
    const fleetPage = new fleetManagementPage(page);

    await fleetPage.navigateToGeolocation();
    await fleetPage.selectSmartLabel(deviceLabel);
    await fleetPage.searchLocation(geolocationData.searchLocation);
    await fleetPage.openSideMenuAndSelectLabel(deviceLabel);
  });

  test("geofencing - Sorting and filtering zones", {tag: [`@smoke`, `@regression`]}, async ({ page }) => {
    const fleetPage = new fleetManagementPage(page);

    await fleetPage.navigateToGeofencing();

    await fleetPage.clickSortColumn(geofencingData.sortColumns[0]);

    await fleetPage.applyMultipleColumnFilters(
      geofencingData.filters.lockDevice.cellName,
      geofencingData.lockDeviceSequence
    );

    await fleetPage.resetFilter(geofencingData.filters.lockDevice.cellName);

    await fleetPage.applyMultipleColumnFilters(
      geofencingData.filters.alertAdmin.cellName,
      geofencingData.alertAdminSequence
    );

    await fleetPage.resetFilter(geofencingData.filters.alertAdmin.cellName);

    await fleetPage.clickRefresh();
  });
});
