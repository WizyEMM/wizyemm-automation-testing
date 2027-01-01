import { faker } from "@faker-js/faker";
import { test as profileTest, expect } from "../../fixtures/profile.fixture";
import config from "../../../utils/env";
import { AdminAccountsPage, AdminUser } from "../../pages/adminaccounts/adminaccounts.page";
import { UserConfigurationPage } from "../../pages/configuration/userconfiguration.page";
import { adminAccountsData } from "../../data/adminaccounts/adminaccountsdata";
import { buildAdminName, buildAdminUser } from "../../pages/adminaccounts/adminaccounts.helpers";
import {
  setCreatedAdmin,
  getCreatedAdmin,
  hasCreatedAdmin,
  updateCreatedAdminName,
  clearCreatedAdmin,
} from "../../data/adminaccounts/adminaccountsdatastore";

/** Own time limit for each cleanup, so a test that times out still deletes what it made. */
const CLEANUP_FIXTURE_TIMEOUT_MS = 60_000;

const shortId = () => faker.string.alphanumeric({ length: 5, casing: "lower" });

/**
 * createRegionalAdmin needs a profile, a Wi-Fi network and a label. Each gets a unique
 * "Auto ..." name and is deleted after the test, pass or fail. Teardown runs in reverse:
 * admin, then label and profile, then Wi-Fi network.
 */
const test = profileTest.extend<{ wifiNetwork: string; deviceLabel: string; regionalAdmin: AdminUser }>({
  wifiNetwork: [
    async ({ page }, use) => {
      const wifiPage = new UserConfigurationPage(page);
      const name = `Auto wifi - ${shortId()}`;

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
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],

  deviceLabel: [
    async ({ page, wifiNetwork }, use) => {
      const admins = new AdminAccountsPage(page);
      const name = `Auto label - ${shortId()}`;

      await page.goto(`${config.baseUrl}/dashboard`);
      await admins.createLabel(name, wifiNetwork);

      await use(name);

      try {
        await page.keyboard.press("Escape");
        await page.goto(`${config.baseUrl}/dashboard`);
        await admins.deleteLabelIfExists(name);
      } catch (error) {
        console.warn(`Could not delete test label "${name}":`, error);
      }
    },
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],

  regionalAdmin: [
    async ({ page, fmProfile, deviceLabel }, use) => {
      const user: AdminUser = {
        ...buildAdminUser(adminAccountsData.users.regionalAdmin),
        label: deviceLabel,
        profileLabel: fmProfile.name,
      };

      await use(user);

      try {
        await page.keyboard.press("Escape");
        await page.goto(`${config.baseUrl}/dashboard`);
        await new AdminAccountsPage(page).deleteAdminIfExists(user.email);
      } catch (error) {
        console.warn(`Could not delete test admin "${user.email}":`, error);
      }
    },
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],
});

test.describe("Admin Accounts Management", () => {
  let adminAccountsPage: AdminAccountsPage;

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      process.env.TEST_ENV === "jamf" && testInfo.tags.includes("@noJamf"),
      "Feature is not available on Jamf"
    );

    // Navigate to dashboard to trigger auth from storageState
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);
    adminAccountsPage = new AdminAccountsPage(page);
    await adminAccountsPage.navigateToAdminAccounts();
  });

  // If a lifecycle test fails, delete its admin so nothing is left behind.
  test.afterEach(async ({}, testInfo) => {
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed && hasCreatedAdmin()) {
      await adminAccountsPage.deleteAdminIfExists(getCreatedAdmin().email);
      clearCreatedAdmin();
    }
  });

  test("sortAdmins - should sort admin accounts by name and email columns", {tag: [`@smoke`, `@regression`]}, async () => {
    
    const { name, email } = adminAccountsData.sortColumns;
    await adminAccountsPage.sortByColumn(name);
    await adminAccountsPage.sortByColumn(email);
  });

  test("filterAdmins - should filter admin accounts by all available roles", {tag: [`@smoke`, `@regression`]}, async () => {
    const { roleFilters } = adminAccountsData;
    await adminAccountsPage.applyRoleFilters(roleFilters);
  });

    test("tableCustomization - should allow users to customize the admin table", {tag: [`@smoke`, `@regression`]}, async () => {
    const { defaults, toHide } = adminAccountsData.columns;
    await adminAccountsPage.columns.verifyCustomizeColumns(defaults, toHide);
  });

  test("tablePagination - should display correct number of items per page", {tag: [`@smoke`, `@regression`]}, async () => {
    const { defaultPageSize, pageSizeOptions } = adminAccountsData.pagination;
    const { pagination } = adminAccountsPage;

    await pagination.selectPageSize(defaultPageSize);
    const total = await pagination.getTotalCount();

    if (total <= defaultPageSize) {
      await pagination.verifySinglePage(total, pageSizeOptions);
    } else {
      await pagination.verifyMultiPage(total, pageSizeOptions);
    }
  });

  test("contactUsAccessibility - User should be redirected to the support page to send a request / message", {tag: [`@smoke`, `@regression`, `@noJamf`]}, async () => {
    await adminAccountsPage.verifyMfaBannerVisible();
    const supportPage = await adminAccountsPage.openContactUs();
    await adminAccountsPage.verifySupportPage(supportPage);
    await supportPage.close();
  });

  test("refreshTable - User should be able to refresh the admin table", {tag: [`@smoke`, `@regression`]}, async () => {
    const { defaultPageSize } = adminAccountsData.pagination;
    const { pagination } = adminAccountsPage;

    await pagination.selectPageSize(defaultPageSize);
    const total = await pagination.getTotalCount();

    await adminAccountsPage.refreshTable();
    await pagination.verifyState(1, defaultPageSize, total);
  });

  // Lifecycle: one admin goes through create → existing email → update → delete, in file order.
  // The later steps skip if createSuperAdmin didn't store an admin.

  test("createSuperAdmin - should create super admin account", {tag: [`@smoke`, `@regression`]}, async () => {
    const newAdmin = buildAdminUser(adminAccountsData.users.superAdmin);

    await adminAccountsPage.createSuperAdmin(newAdmin);
    setCreatedAdmin(newAdmin);

    await adminAccountsPage.searchUser(newAdmin.email);
    await adminAccountsPage.verifyUserExists(newAdmin.email);
  });

  test("createExistingEmail - should not create an admin with an existing email", {tag: [`@regression`]}, async () => {
    test.skip(!hasCreatedAdmin(), "Needs the admin from createSuperAdmin");
    const existing = getCreatedAdmin();

    await adminAccountsPage.createAdminWithExistingEmail({ ...existing, ...buildAdminName() });

    await adminAccountsPage.searchUser(existing.email);
    await adminAccountsPage.verifyUserCount(existing.email, 1);
  });

  test("updateSuperAdmin - should cancel then save a name change", {tag: [`@smoke`, `@regression`]}, async () => {
    test.skip(!hasCreatedAdmin(), "Needs the admin from createSuperAdmin");
    const admin = getCreatedAdmin();
    const oldName = `${admin.firstName} ${admin.lastName}`;
    const newName = buildAdminName();

    await adminAccountsPage.searchUser(admin.email);

    await adminAccountsPage.openAdminDetails(admin.email, oldName);
    await adminAccountsPage.cancelAdminUpdate(newName.firstName, newName.lastName);
    await adminAccountsPage.verifyUserName(admin.email, admin.firstName, admin.lastName);

    await adminAccountsPage.openAdminDetails(admin.email, oldName);
    await adminAccountsPage.updateAdminName(newName.firstName, newName.lastName);
    updateCreatedAdminName(newName.firstName, newName.lastName);
    await adminAccountsPage.verifyUserName(admin.email, newName.firstName, newName.lastName);
  });

  test("deleteSuperAdmin - should cancel then confirm removing the admin", {tag: [`@smoke`, `@regression`]}, async () => {
    test.skip(!hasCreatedAdmin(), "Needs the admin from createSuperAdmin");
    const admin = getCreatedAdmin();

    await adminAccountsPage.searchUser(admin.email);
    await adminAccountsPage.selectUserByEmail(admin.email);

    await adminAccountsPage.cancelRemoveSelectedUser();
    await adminAccountsPage.verifyUserCount(admin.email, 1);

    await adminAccountsPage.deleteSelectedUser();
    clearCreatedAdmin();

    await adminAccountsPage.refreshTable();
    await adminAccountsPage.verifyUserNotExists(admin.email);
  });

  test("createRegionalAdmin - should create regional administrator with profile and label", {tag: [`@regression`]}, async ({ regionalAdmin }) => {
    await adminAccountsPage.navigateToAdminAccounts();
    await adminAccountsPage.createRegionalAdmin(regionalAdmin);

    await adminAccountsPage.searchUser(regionalAdmin.email);
    await adminAccountsPage.verifyUserExists(regionalAdmin.email);
    await adminAccountsPage.selectUserByEmail(regionalAdmin.email);
    await adminAccountsPage.deleteSelectedUser();
    await adminAccountsPage.verifyUserNotExists(regionalAdmin.email);
  });

  test("completeWorkflowAdmins - should perform complete workflow: sort, filter, create, and delete", {tag: [`@smoke`, `@regression`]}, async () => {
    const { sortColumns, roleFilters, users } = adminAccountsData;

    await adminAccountsPage.sortByColumn(sortColumns.name);
    await adminAccountsPage.sortByColumn(sortColumns.email);

    await adminAccountsPage.applyRoleFilters(roleFilters.slice(0, 3));
    await adminAccountsPage.resetFilters("filter");

    const newUser = buildAdminUser(users.superAdmin);

    await adminAccountsPage.createSuperAdmin(newUser);
    await adminAccountsPage.searchUser(newUser.email);
    await adminAccountsPage.verifyUserExists(newUser.email);

    await adminAccountsPage.selectUserByEmail(newUser.email);
    await adminAccountsPage.deleteSelectedUser();
    await adminAccountsPage.refreshTable();
    await adminAccountsPage.verifyUserNotExists(newUser.email);
  });
});
