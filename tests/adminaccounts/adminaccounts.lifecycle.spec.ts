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

// One admin goes through create → duplicate → update → delete, in order.
// If a step fails, the rest are skipped and afterEach deletes the admin.
test.describe.configure({ mode: "serial" });

test.describe("Admin Account Lifecycle", () => {
  let adminAccountsPage: AdminAccountsPage;

  test.beforeEach(async ({ page }) => {
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);
    adminAccountsPage = new AdminAccountsPage(page);
    await adminAccountsPage.navigateToAdminAccounts();
  });

  test.afterEach(async ({}, testInfo) => {
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed && hasCreatedAdmin()) {
      await adminAccountsPage.deleteAdminIfExists(getCreatedAdmin().email);
      clearCreatedAdmin();
    }
  });

  test("createSuperAdmin - should create super admin account", {tag: [`@smoke`, `@regression`]}, async () => {
    const newAdmin = buildAdminUser(adminAccountsData.users.superAdmin);

    await adminAccountsPage.createSuperAdmin(newAdmin);
    setCreatedAdmin(newAdmin);

    await adminAccountsPage.searchUser(newAdmin.email);
    await adminAccountsPage.verifyUserExists(newAdmin.email);
  });

  test("createExistingEmail - should not create an admin with an existing email", {tag: [`@regression`]}, async () => {
    const existing = getCreatedAdmin();
    const duplicate = { ...existing, ...buildAdminName() };

    await adminAccountsPage.createAdminWithExistingEmail(duplicate);

    await adminAccountsPage.searchUser(existing.email);
    await adminAccountsPage.verifyUserCount(existing.email, 1);
  });

  test("updateSuperAdmin - should cancel then save a name change", {tag: [`@smoke`, `@regression`]}, async () => {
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
});
