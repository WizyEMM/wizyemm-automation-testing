import { Page, Locator, expect, Response } from "@playwright/test";
import { adminAccountsData } from "./adminaccountsdata";
import {
  applyAdminRoleFilters,
  resetAdminFilters,
  waitForAdminSuccessMessage,
  waitForAdminTable,
} from "./adminaccounts.helpers";
import { AdminAccountsPagination } from "./components/adminaccounts.pagination";
import { AdminAccountsColumns } from "./components/adminaccounts.columns";

/**
 * Admin Accounts: search/refresh GET 200, create POST 201, DELETE 5s + 200/204; navigate uses URL + table
 * (list GET may be skipped on client-side nav — see navigateToAdminAccounts).
 */
export interface AdminUser {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: string;
  label?: string;
  profileLabel?: string;
}

export class AdminAccountsPage {
  private readonly page: Page;
  readonly pagination: AdminAccountsPagination;
  readonly columns: AdminAccountsColumns;

  private readonly createButton: Locator;
  private readonly removeButton: Locator;
  private readonly refreshButton: Locator;
  private readonly okButton: Locator;
  private readonly searchInput: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly emailInput: Locator;
  private readonly passwordInput: Locator;
  private readonly confirmPasswordInput: Locator;
  private readonly roleDropdown: Locator;
  private readonly profileInput: Locator;
  private readonly profileLabelInput: Locator;

  /** Browser list route (e.g. staging …/admin-accounts) — skip redundant list GET when already here. */
  private isOnAdministratorsListPage(): boolean {
    const path = new URL(this.page.url()).pathname.replace(/\/$/, "") || "/";
    return path === "/admin-accounts";
  }

  constructor(page: Page) {
    this.page = page;
    this.pagination = new AdminAccountsPagination(page);
    this.columns = new AdminAccountsColumns(page);
    this.createButton = page.getByRole("button", { name: "Create" });
    this.removeButton = page.getByRole("button", { name: "Remove" });
    this.refreshButton = page.getByRole("button", { name: "Refresh" });
    this.okButton = page.getByRole("button", { name: "OK" });
    this.searchInput = page.locator("#tableAdministratorsColumns-search-input");
    this.firstNameInput = page.locator("#firstName");
    this.lastNameInput = page.locator("#lastName");
    this.emailInput = page.locator("#email");
    this.passwordInput = page.locator("#password");
    this.confirmPasswordInput = page.locator("#confirmPassword");
    this.roleDropdown = page.locator("#create-admin-role");
    this.profileInput = page.locator("#profile");
    this.profileLabelInput = page.locator("#name");
  }

  async createProfile(): Promise<void> {
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.profileManagementLink,
      })
      .click();
    await waitForAdminTable(this.page);
    await this.createButton.click();
    await this.profileLabelInput.fill(
      adminAccountsData.users.regionalAdmin.profileLabel
    );
    await this.page
      .locator('input[type="radio"][value="FULLY_MANAGED"]')
      .check();
    const responsePromise = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
    await this.okButton.click();
    await responsePromise;
  }

  private get updateDialog(): Locator {
    return this.page.getByRole("dialog", { name: adminAccountsData.dialogs.update });
  }

  /** Opens the "Update Administrator" dialog by clicking the admin's name in their row. */
  async openAdminDetails(email: string, fullName: string): Promise<void> {
    // Close the "Select fields to be searched" dropdown left open by searchUser.
    await this.page.keyboard.press("Escape");
    await waitForAdminTable(this.page);
    await this.rowByEmail(email).getByText(fullName, { exact: true }).click();
    await expect(this.updateDialog).toBeVisible();
  }

  private async fillUpdateName(firstName: string, lastName: string): Promise<void> {
    await this.updateDialog.getByRole("textbox", { name: /First Name/ }).fill(firstName);
    await this.updateDialog.getByRole("textbox", { name: /Last Name/ }).fill(lastName);
  }

  /** Types a new name, then clicks Cancel: nothing should be saved. */
  async cancelAdminUpdate(firstName: string, lastName: string): Promise<void> {
    await this.fillUpdateName(firstName, lastName);
    await this.updateDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(this.updateDialog).toBeHidden();
  }

  /** Types a new name, then clicks OK: PATCH must return 200. */
  async updateAdminName(firstName: string, lastName: string): Promise<void> {
    await this.fillUpdateName(firstName, lastName);
    await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/administrators") &&
          resp.request().method() === "PATCH" &&
          resp.status() === 200
      ),
      this.updateDialog.getByRole("button", { name: "OK" }).click(),
    ]);
    await expect(this.updateDialog).toBeHidden();
  }

  async deleteProfile(): Promise<void> {
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.profileManagementLink,
      })
      .click();
    await this.page
      .locator("#tableProfilesColumns-search-input")
      .fill(adminAccountsData.users.regionalAdmin.profileLabel);
    await this.page.keyboard.press("Enter");
    await this.page.locator('input[type="checkbox"]').first().check();
    await this.removeButton.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles/") &&
        resp.status() === 204 &&
        resp.request().method() === "DELETE"
    );
  }

  async createWiFiNetwork(): Promise<void> {
    await this.page
      .getByRole("menuitem", {
        name: adminAccountsData.navigation.configurationLink,
      })
      .click();
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.wifiNetworksLink,
      })
      .waitFor({ state: "visible" });
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.wifiNetworksLink,
      })
      .click();
    await this.createButton.click();
    const wifiDialog = this.page
      .locator('[role="dialog"]')
      .filter({ hasText: "New Wi-Fi Network" });
    await wifiDialog.waitFor({ state: "visible" });
    await wifiDialog.locator("#name").fill(adminAccountsData.labels.wifiLabel);
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
  }

  async deleteWiFiNetwork(): Promise<void> {
    await this.page
      .getByRole("menuitem", {
        name: adminAccountsData.navigation.configurationLink,
      })
      .click();
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.wifiNetworksLink,
      })
      .waitFor({ state: "visible" });
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.wifiNetworksLink,
      })
      .click();
    await this.page
      .locator("#tableWifiNetworksColumns-search-input")
      .fill(adminAccountsData.labels.wifiLabel);
    await this.page.keyboard.press("Enter");
    await this.refreshButton.click();
    await this.page.locator('input[type="checkbox"]').first().check();
    await this.removeButton.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks") &&
        resp.status() === 204 &&
        resp.request().method() === "DELETE"
    );
  }

  async createLabel(): Promise<void> {
    await this.page
      .getByRole("menuitem", {
        name: adminAccountsData.navigation.fleetManagementLink,
      })
      .click();
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.androidDeviceListLink,
      })
      .waitFor({ state: "visible" });
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.androidDeviceListLink,
      })
      .click();
    const manageLabelsButton = this.page.getByRole("button", {
      name: "Manage Labels",
    });
    await manageLabelsButton.waitFor({ state: "visible", timeout: 10000 });

    await manageLabelsButton.click();
    await this.createButton.click();
    await this.page
      .locator("#name")
      .fill(adminAccountsData.users.regionalAdmin.label);
    await this.page.getByText("Red", { exact: true }).click();
    const wifiSelector = this.page.locator("#wifi-network-selector");
    await wifiSelector.click();
    await wifiSelector.waitFor({ state: "visible" });
    await wifiSelector.fill(adminAccountsData.labels.wifiLabel);
    const wifiOptionName = `${adminAccountsData.labels.wifiLabel} (${adminAccountsData.labels.wifiLabel})`;
    const wifiOptions = this.page.getByRole("option", { name: wifiOptionName });
    const optionCount = await wifiOptions.count();

    if (optionCount === 0) {
      throw new Error(`WiFi option '${wifiOptionName}' not found in dropdown`);
    }

    const optionToSelect =
      optionCount >= 3
        ? wifiOptions.first()
        : this.getDropdownOption(wifiOptionName);

    await optionToSelect.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v2/labels") &&
        resp.request().method() === "POST" &&
        resp.status() === 201
    );
  }

  async deleteLabel(): Promise<void> {
    await this.page
      .getByRole("menuitem", {
        name: adminAccountsData.navigation.fleetManagementLink,
      })
      .click();
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.androidDeviceListLink,
      })
      .waitFor({ state: "visible" });
    await this.page
      .getByRole("link", {
        name: adminAccountsData.navigation.androidDeviceListLink,
      })
      .click();
    await this.page.getByRole("button", { name: "Manage Labels" }).click();
    await this.page.getByRole("button", { name: "Edit/Delete" }).click();
    const dialog = this.page.getByLabel("Manage Labels");
    await dialog.waitFor({ state: "visible" });
    await this.page
      .locator("#undefined-labels-search-input")
      .fill(adminAccountsData.users.regionalAdmin.label);
    await this.page.keyboard.press("Enter");
    const spinner = dialog.locator('svg[data-icon="loading"]');
    await spinner.waitFor({ state: "visible" }).catch(() => {});
    await spinner.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
    await dialog.getByRole("button", { name: "Refresh" }).click();
    await spinner.waitFor({ state: "visible" }).catch(() => {});
    await spinner.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
    await dialog
      .getByText(adminAccountsData.users.regionalAdmin.label)
      .waitFor({
        state: "visible",
        timeout: 5000,
      });
    const tableBody = dialog.locator("tbody");
    await tableBody.locator('input[type="checkbox"]').first().check();
    await this.removeButton.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v2/labels") &&
        resp.status() === 204 &&
        resp.request().method() === "DELETE"
    );
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await dialog.waitFor({ state: "detached" });
  }

  async cleanupTest(): Promise<void> {
    const cancelButton = this.page.getByRole("button", { name: "Cancel" });
    if ((await cancelButton.count()) > 0) {
      await cancelButton.click().catch(() => {});
      await this.page
        .locator(".ant-modal-wrap")
        .waitFor({ state: "detached" })
        .catch(() => {});
    }
  }

  async navigateToAdminAccounts(): Promise<void> {
    if (this.isOnAdministratorsListPage()) {
      await waitForAdminTable(this.page);
      return;
    }

    // URL + table — client nav may not refetch list (cache) or may return 304; mandatory GET+200 caused timeouts.
    await Promise.all([
      this.page.waitForURL(/\/admin-accounts$/),
      this.page
        .getByRole("link", {
          name: adminAccountsData.navigation.adminAccountsLink,
        })
        .click(),
    ]);
    await waitForAdminTable(this.page);
  }

  async sortByColumn(columnName: string, times: number = 3): Promise<void> {
    const columnLocator = this.page
      .locator("#app")
      .getByText(columnName, { exact: true });

    for (let i = 0; i < times; i++) {
      await columnLocator.click();
      await waitForAdminTable(this.page);
    }
  }

  async applyRoleFilters(filters: readonly string[]): Promise<void> {
    await applyAdminRoleFilters(this.page, "filter", filters);
  }

  async resetFilters(filterName: string): Promise<void> {
    await resetAdminFilters(this.page, filterName);
  }

  async openCreateDialog(): Promise<void> {
    await this.createButton.click();
    await this.page.locator('[role="dialog"]').waitFor({ state: "visible" });
    await this.firstNameInput.waitFor({ state: "visible" });
    await this.roleDropdown.waitFor({ state: "attached", timeout: 5000 });
  }

  async fillUserBasicInfo(user: AdminUser): Promise<void> {
    await this.firstNameInput.fill(user.firstName);
    await this.lastNameInput.fill(user.lastName);
    await this.emailInput.fill(user.email);
  }

  async selectRole(role: string): Promise<void> {
    await this.roleDropdown.click();
    await this.page.getByTitle(role).locator("div").click();
  }

  async selectRoleById(roleId: string): Promise<void> {
    await this.roleDropdown.click();
    await this.page.locator(`#${roleId}`).locator("div").click();
  }

  async selectLabel(labelText: string): Promise<void> {
    await this.page.locator("#selector-label-0").click();
    await this.page.locator("#selector-label-0").fill(labelText);
    await this.getDropdownOption(labelText, 1).click();
  }

  async selectProfile(profileLabel: string): Promise<void> {
    await this.profileInput.click();
    await this.profileInput.fill(profileLabel);
    await this.getDropdownOption(profileLabel, 1).click();
  }

  async fillPassword(password: string): Promise<void> {
    await this.passwordInput.fill(password);
    await this.confirmPasswordInput.fill(password);
  }

  async submitUserCreation(): Promise<void> {
    // POST create + assert 201 (aligned with profile create flow).
    const [createResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/administrators") &&
          resp.request().method() === "POST" &&
          resp.status() === 201
      ),
      this.okButton.click(),
    ]);
    expect(createResponse.status()).toBe(201);
    await this.page.locator('[role="dialog"]').waitFor({
      state: "detached",
      timeout: 10000,
    });
  }

  async createSuperAdmin(user: AdminUser): Promise<void> {
    await this.openCreateDialog();
    await this.fillUserBasicInfo(user);
    await this.selectRole(user.role);
    await this.fillPassword(user.password);
    await this.submitUserCreation();
    await waitForAdminTable(this.page);
  }

  /** Tries to create an admin whose email already exists: POST 400, "User already exists", dialog stays open. */
  async createAdminWithExistingEmail(user: AdminUser): Promise<void> {
    const createDialog = this.page.getByRole("dialog", { name: adminAccountsData.dialogs.create });

    await this.openCreateDialog();
    await this.fillUserBasicInfo(user);
    await this.selectRole(user.role);
    await this.fillPassword(user.password);

    const [createResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/administrators") &&
          resp.request().method() === "POST"
      ),
      createDialog.getByRole("button", { name: "OK" }).click(),
    ]);
    expect(createResponse.status()).toBe(400);
    await expect(this.page.getByText(adminAccountsData.messages.duplicateEmail)).toBeVisible();
    await expect(createDialog).toBeVisible();

    await createDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(createDialog).toBeHidden();
  }

  async createRegionalAdmin(user: AdminUser): Promise<void> {
    await this.openCreateDialog();
    await this.fillUserBasicInfo(user);
    await this.selectRoleById(user.role);

    if (user.label) {
      await this.selectLabel(user.label);
    }

    if (user.profileLabel) {
      await this.selectProfile(user.profileLabel);
    }

    await this.fillPassword(user.password);
    await this.submitUserCreation();
    await waitForAdminTable(this.page);
  }

  async searchUser(email: string): Promise<void> {
    const [searchResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/administrators") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      (async () => {
        await this.searchInput.click();
        await this.searchInput.fill(email);
      })(),
    ]);
    expect(searchResponse.status()).toBe(200);
  }

  async selectUserByEmail(email: string): Promise<void> {
    await waitForAdminTable(this.page);

    await this.rowByEmail(email).getByRole("checkbox").check();
  }

  private rowByEmail(email: string): Locator {
    return this.page.getByRole("row").filter({ hasText: email });
  }

  private get removeConfirm(): Locator {
    return this.page
      .getByRole("tooltip")
      .filter({ hasText: adminAccountsData.messages.removeConfirm });
  }

  /** Clicks Remove, then Cancel in the confirmation: nothing should be deleted. */
  async cancelRemoveSelectedUser(): Promise<void> {
    await this.removeButton.click();
    await expect(this.removeConfirm).toBeVisible();
    await this.removeConfirm.getByRole("button", { name: "Cancel" }).click();
    await expect(this.removeConfirm).toBeHidden();
  }

  async deleteSelectedUser(): Promise<void> {
    await this.removeButton.click();

    const deleteResponsePromise = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/administrators/") &&
        resp.request().method() === "DELETE",
      { timeout: 5_000 }
    );

    await this.removeConfirm.getByRole("button", { name: "OK" }).click();

    let deleteResponse: Response | null = null;
    try {
      deleteResponse = await deleteResponsePromise;
    } catch {
      deleteResponse = null;
    }

    expect(
      deleteResponse,
      "DELETE must complete when removing an administrator"
    ).not.toBeNull();
    expect([200, 204]).toContain(deleteResponse!.status());
  }

  async refreshTable(): Promise<void> {
    const [refreshResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/administrators") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      this.refreshButton.click(),
    ]);
    expect(refreshResponse.status()).toBe(200);
  }

  async verifyUserExists(email: string): Promise<void> {
    await this.page.keyboard.press("Escape");
    await waitForAdminTable(this.page);
    await expect(
      this.page.getByRole("row").filter({ hasText: email })
    ).toBeVisible();
  }

  async verifyUserName(
    email: string,
    firstName: string,
    lastName: string
  ): Promise<void> {
    await waitForAdminTable(this.page);
    await expect(
      this.page.getByRole("row").filter({ hasText: email })
    ).toContainText(`${firstName} ${lastName}`);
  }

  async verifyUserNotExists(email: string): Promise<void> {
    await expect(this.rowByEmail(email)).toHaveCount(0);
  }

  async verifyUserCount(email: string, expected: number): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.rowByEmail(email)).toHaveCount(expected);
  }

  /**
   * Cleanup: deletes the admin with this email if it still exists.
   * Reloads first so a search box already holding this email can't block the search.
   */
  async deleteAdminIfExists(email: string): Promise<void> {
    await this.page.reload();
    await this.navigateToAdminAccounts();
    await this.searchUser(email);
    await this.page.keyboard.press("Escape");
    const row = this.rowByEmail(email);
    await row.waitFor({ state: "visible", timeout: 5_000 }).catch(() => {});
    if ((await row.count()) === 0) return;
    await this.selectUserByEmail(email);
    await this.deleteSelectedUser();
  }

  // ---------- MFA banner / Contact us ----------

  private get mfaBanner(): Locator {
    return this.page
      .getByRole("alert")
      .filter({ hasText: adminAccountsData.contactUs.bannerText });
  }

  async verifyMfaBannerVisible(): Promise<void> {
    await expect(this.mfaBanner).toBeVisible();
  }

  /** Clicks "contact us" in the MFA banner and returns the support page, which opens in a new tab. */
  async openContactUs(): Promise<Page> {
    const [supportPage] = await Promise.all([
      this.page.waitForEvent("popup"),
      this.mfaBanner
        .getByRole("link", { name: adminAccountsData.contactUs.linkName })
        .click(),
    ]);
    await supportPage.waitForLoadState("domcontentloaded");
    return supportPage;
  }

  async verifySupportPage(supportPage: Page): Promise<void> {
    const { supportUrl, supportHeading, messageFormHeading } = adminAccountsData.contactUs;

    await expect(supportPage).toHaveURL(supportUrl);
    await expect(
      supportPage.getByRole("heading", { name: supportHeading, level: 1 })
    ).toBeVisible();
    await expect(
      supportPage.getByRole("heading", { name: messageFormHeading })
    ).toBeVisible();
  }

  private getDropdownOption(value: string, occurrence: number = 0): Locator {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exactMatch = new RegExp(`^${escaped}$`);
    return this.page
      .locator("div")
      .filter({ hasText: exactMatch })
      .nth(occurrence);
  }
}
