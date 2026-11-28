import { test, expect } from "../_base/jamfTest";
import config from "../../utils/env";
import { AdminAccountsPage } from "./adminaccounts.page";
import { adminAccountsData } from "./adminaccountsdata";
import { buildAdminUser } from "./adminaccounts.helpers";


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

  test("sortAdmins - should sort admin accounts by name and email columns", {tag: [`@smoke`, `@regression`]}, async () => {
    
    const { name, email } = adminAccountsData.sortColumns;
    await adminAccountsPage.sortByColumn(name);
    await adminAccountsPage.sortByColumn(email);
  });

  test("filterAdmins - should filter admin accounts by all available roles", {tag: [`@smoke`, `@regression`]}, async () => {
    const { roleFilters } = adminAccountsData;
    await adminAccountsPage.applyRoleFilters(roleFilters);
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
