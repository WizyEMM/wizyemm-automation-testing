import { test, expect } from "../_base/jamfTest";
import config from "../../utils/env";
import { AdminAccountsPage } from "./adminaccounts.page";
import { adminAccountsData } from "./adminaccountsdata";
import { buildAdminName, buildAdminUser } from "./adminaccounts.helpers";
import {
  setCreatedAdmin,
  getCreatedAdmin,
  hasCreatedAdmin,
  updateCreatedAdminName,
  clearCreatedAdmin,
} from "./adminaccountsdatastore";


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

  test("createRegionalAdmin - should create regional administrator with profile and label", {tag: [`@regression`]}, async () => {
    await adminAccountsPage.createProfile();
    await adminAccountsPage.createWiFiNetwork();
    await adminAccountsPage.createLabel();
    await adminAccountsPage.navigateToAdminAccounts();
    const newUser = buildAdminUser(adminAccountsData.users.regionalAdmin);

    await adminAccountsPage.createRegionalAdmin(newUser);

    await adminAccountsPage.searchUser(newUser.email);
    await adminAccountsPage.verifyUserExists(newUser.email);
    await adminAccountsPage.selectUserByEmail(newUser.email);
    await adminAccountsPage.deleteSelectedUser();
    await adminAccountsPage.cleanupTest();
    await adminAccountsPage.deleteProfile();
    await adminAccountsPage.deleteLabel();
    await adminAccountsPage.deleteWiFiNetwork();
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
