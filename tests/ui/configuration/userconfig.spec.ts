import { faker } from "@faker-js/faker";
import { test, expect } from "../../fixtures/user.fixture";
import config from "../../../utils/env";
import { UserConfigurationPage } from "../../pages/configuration/userconfiguration.page";
import { userConfigurationData } from "../../data/configuration/userconfigurationdata";

test.describe.configure({ timeout: 60_000 });

test.beforeEach(async ({ page }) => {
  // Navigate to dashboard to trigger auth from storageState
  await page.goto(`${config.baseUrl}/dashboard`);
  await expect(page).toHaveURL(/dashboard/);
});

test("userSort - sort users by types", async ({ page }) => {
  const userConfigPage = new UserConfigurationPage(page);

  await userConfigPage.waitForSideMenu();
  await userConfigPage.navigateToUsers();
  await userConfigPage.restoreDefaultColumns();
  await userConfigPage.sortUserColumns();

  await userConfigPage.filterByUserType(
    userConfigurationData.userTypes.regular
  );

  await userConfigPage.uncheckFilterByUserType(
    userConfigurationData.userTypes.regular
  );
  await userConfigPage.filterByUserType(
    userConfigurationData.userTypes.staging
  );

  await userConfigPage.uncheckFilterByUserType(
    userConfigurationData.userTypes.staging
  );

  await userConfigPage.hideColumn("Action");
  await userConfigPage.restoreDefaultColumns();
  await userConfigPage.expectColumnVisible("Action");
});

test.describe("User CRUD Operations", () => {
  let userConfigPage: UserConfigurationPage;

  test.beforeEach(async ({ page }) => {
    userConfigPage = new UserConfigurationPage(page);
    await userConfigPage.waitForSideMenu();
    await userConfigPage.navigateToUsers();
  });

  test("createUser - should create a new user", {tag: [`@smoke`, `@regression`]}, async ({ page, newUser }) => {
    await userConfigPage.createUser(newUser);

    await userConfigPage.searchUserByEmail(newUser.email);
    await expect(page.getByText(newUser.username)).toBeVisible();
  });

  test("updateUser - should update an existing user", {tag: [`@smoke`, `@regression`]}, async ({ page, newUser }) => {
    const firstNameEdit = faker.person.firstName();
    const lastNameEdit = faker.person.lastName();

    await userConfigPage.createUser(newUser);

    await userConfigPage.searchUserByEmail(newUser.email);
    await userConfigPage.updateUser(newUser.username, firstNameEdit, lastNameEdit);

    const row = page.getByRole("row", { name: newUser.username });
    await expect(row).toContainText(firstNameEdit);
    await expect(row).toContainText(lastNameEdit);
  });

  test("deleteUser - should delete a user", {tag: [`@smoke`, `@regression`]}, async ({ page, newUser }) => {
    await userConfigPage.createUser(newUser);

    await userConfigPage.searchUserByEmail(newUser.email);
    await userConfigPage.deleteUser(newUser.username);
    await userConfigPage.refreshTable();
    await expect(page.getByRole("row", { name: newUser.username })).toHaveCount(0);
  });
});

test("newWifi - create, search, update, and delete new Configuration Wi-Fi Networks wifi", {tag: [`@smoke`, `@regression`]}, async ({ page }) => {
  const userConfigPage = new UserConfigurationPage(page);
  const { wifi, navigation } = userConfigurationData;

  await userConfigPage.waitForSideMenu();
  const wifiName = `${wifi.name}.${Math.random().toString(36).substring(2, 9)}`;
  const newWifiName = `${wifi.name}.${Math.random()
    .toString(36)
    .substring(2, 9)}`;

  await userConfigPage.navigateToWifiNetworks();

  await userConfigPage.clickSortColumn("Name");
  await userConfigPage.clickSortColumn("SSID");

  await userConfigPage.createWifiNetwork(wifiName);

  await userConfigPage.configureWifiSecurity(
    wifi.password,
    wifi.securityProtocol
  );

  await userConfigPage.navigateToWifiNetworks();
  await userConfigPage.searchWifiByName(wifiName);

  await userConfigPage.updateWifiNetwork(wifiName, newWifiName, newWifiName);

  await userConfigPage.navigateToWifiNetworks();
  await userConfigPage.searchWifiByName(newWifiName);
  await userConfigPage.deleteWifiNetwork(newWifiName);
  await userConfigPage.refreshTable();
});

test("bundledActions - create bundled action and add action", {tag: [`@smoke`, `@regression`]}, async ({ page }) => {
  const userConfigPage = new UserConfigurationPage(page);
  const { bundledActions } = userConfigurationData;

  await userConfigPage.waitForSideMenu();
  const bundleName = `${bundledActions.name}.${Math.random()
    .toString(36)
    .substring(2, 9)}`;

  await userConfigPage.navigateToBundledActions();
  await userConfigPage.clickSortColumn("Name");

  await userConfigPage.createBundledAction(bundleName);

  await userConfigPage.addActionToBundledAction(bundledActions.actionType);
});

test("oemSettings - toggle manufacturer visibility in OEM Integration settings page", {tag: [`@smoke`, `@regression`]}, async ({ page }) => {
  const userConfigPage = new UserConfigurationPage(page);
  const { manufacturers } = userConfigurationData;

  await userConfigPage.waitForSideMenu();
  await userConfigPage.navigateToOEMIntegration();

  for (const manufacturer of manufacturers) {
    await userConfigPage.toggleManufacturerVisibility(manufacturer);
    await userConfigPage.toggleManufacturerVisibility(manufacturer);
  }
});
