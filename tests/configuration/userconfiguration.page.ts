import { Page, expect } from "@playwright/test";
import { userConfigurationData } from "./userconfigurationdata";

export class UserConfigurationPage {
  constructor(private page: Page) {}

  private get createButton() {
    return this.page.getByRole("button", { name: "Create" });
  }

  private get createPlusButton() {
    return this.page.getByRole("button", { name: "plus Create" });
  }

  private get okButton() {
    return this.page.getByRole("button", { name: "OK" });
  }

  private get removeButton() {
    return this.page.getByRole("button", { name: "Remove" });
  }

  private get refreshButton() {
    return this.page.getByRole("button", { name: "Refresh" });
  }

  private get applyButton() {
    return this.page.getByRole("button", { name: "Apply" });
  }

  private get resetButton() {
    return this.page.getByRole("button", { name: "Reset" });
  }

  private getFilterButton(columnName: "Type" | "Source") {
    return this.page
      .getByRole("columnheader", { name: `${columnName} filter` })
      .getByRole("button", { name: "filter" });
  }

  private get controlButton() {
    return this.page.getByRole("button", { name: "control" });
  }

  private get saveButton() {
    return this.page.getByRole("button", { name: "save Save" });
  }

  private get addActionButton() {
    return this.page.getByRole("button", { name: "plus Add action" });
  }

  private get configurationItem() {
    return this.page.getByRole("menuitem", {
      name: userConfigurationData.navigation.configuration,
    });
  }

  async waitForSideMenu(): Promise<void> {
    // Wait for the side menu to render. The submenu itself is opened by
    // openConfigurationPage(), because the app can collapse it again.
    await expect(this.configurationItem).toBeVisible({ timeout: 60_000 });
  }

  /**
   * The side menu re-renders shortly after load (extra items arrive), which
   * collapses the Configuration submenu. Retry open + click until the URL
   * shows we actually landed on the page.
   */
  private async openConfigurationPage(
    linkName: string,
    path: string
  ): Promise<void> {
    const link = this.page
      .locator("ul.ant-menu-root")
      .getByRole("link", { name: linkName, exact: true });

    await expect(async () => {
      if (
        (await this.configurationItem.getAttribute("aria-expanded")) !== "true"
      ) {
        await this.configurationItem.click({ timeout: 5_000 });
      }
      await link.click({ timeout: 2_000 });
      await expect(this.page).toHaveURL(new RegExp(`${path}(\\?|$)`), {
        timeout: 5_000,
      });
    }).toPass({ timeout: 45_000 });
  }

  async navigateToUsers() {
    const { navigation, paths } = userConfigurationData;
    await this.openConfigurationPage(navigation.users, paths.users);
  }

  async navigateToWifiNetworks() {
    const { navigation, paths } = userConfigurationData;
    await this.openConfigurationPage(navigation.wifiNetworks, paths.wifiNetworks);
  }

  async navigateToBundledActions() {
    const { navigation, paths } = userConfigurationData;
    await this.openConfigurationPage(
      navigation.bundledActions,
      paths.bundledActions
    );
  }

  async navigateToOEMIntegration() {
    const { navigation, paths } = userConfigurationData;
    await this.openConfigurationPage(
      navigation.oemIntegration,
      paths.oemIntegration
    );
  }

  async sortUserColumns() {
    await this.clickSortColumn("Username");
    await this.clickSortColumn("Email");
    await this.clickSortColumn("First Name");
    await this.clickSortColumn("Last Name");
    await this.clickSortColumn("Devices");
  }

  async filterByUserType(userType: "Regular" | "Staging") {
    await this.getFilterButton("Type").click();
    await this.page
      .getByRole("menuitem", { name: userType })
      .getByLabel("")
      .check();
    await this.okButton.click();
  }

  async uncheckFilterByUserType(userType: "Regular" | "Staging") {
    await this.getFilterButton("Type").click();
    await this.page
      .getByRole("menuitem", { name: userType })
      .getByLabel("")
      .uncheck();
    await this.okButton.click();
  }

  async resetFilter() {
    await this.getFilterButton("Type").click();
    await this.resetButton.click();
    await this.okButton.click();
  }

  private get columnsPopup() {
    return this.page.getByRole("tooltip", { name: /Columns to display/ });
  }

  private getColumnHeader(columnName: string) {
    return this.page.getByRole("columnheader", { name: columnName });
  }

  /**
   * Column choices are saved for the admin, so a run that hid a column (or a
   * run that failed halfway) changes the table for every later run. Put the
   * default columns back first so the Type filter is always there.
   */
  async restoreDefaultColumns() {
    await this.controlButton.click();
    await expect(this.columnsPopup).toBeVisible();
    await this.columnsPopup
      .getByRole("button", { name: "Restore Defaults" })
      .click();
    await this.columnsPopup.getByRole("button", { name: "Apply" }).click();
    await expect(this.getColumnHeader("Type")).toBeVisible();
    await this.closeColumnsPopup();
  }

  async hideColumn(columnName: string) {
    await this.controlButton.click();
    await expect(this.columnsPopup).toBeVisible();
    // The column tree has no accessible checkbox: use the checkbox of the node
    // with this column's name.
    await this.columnsPopup
      .locator(".ant-tree-treenode", { hasText: columnName })
      .first()
      .locator(".ant-tree-checkbox")
      .click();
    await this.columnsPopup.getByRole("button", { name: "Apply" }).click();
    await expect(this.getColumnHeader(columnName)).toBeHidden();
    await this.closeColumnsPopup();
  }

  /** Apply keeps the popup open; the control button toggles it closed. */
  private async closeColumnsPopup() {
    await this.controlButton.click();
    await expect(this.columnsPopup).toBeHidden();
  }

  async expectColumnVisible(columnName: string) {
    await expect(this.getColumnHeader(columnName)).toBeVisible();
  }

  async createUser(userData: {
    username: string;
    password: string;
    firstName: string;
    lastName: string;
    email: string;
  }) {
    await this.createButton.click();
    await this.page
      .getByRole("textbox", { name: "* Username :" })
      .fill(userData.username);
    await this.page
      .getByRole("textbox", { name: "Password :", exact: true })
      .fill(userData.password);
    await this.page
      .getByRole("textbox", { name: "* Confirm Password :", exact: true })
      .fill(userData.password);
    await this.page
      .getByRole("textbox", { name: "First Name :" })
      .fill(userData.firstName);
    await this.page
      .getByRole("textbox", { name: "Last Name :" })
      .fill(userData.lastName);
    await this.page
      .getByRole("textbox", { name: "* Email :" })
      .fill(userData.email);
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/users") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
  }

  /**
   * Filters the table by email and waits for the filtered list to load (the
   * table shows "No data" while it loads). Returns how many users matched.
   */
  async searchUserByEmail(email: string): Promise<number> {
    const filtered = this.page.waitForResponse(
      (resp) =>
        resp.request().method() === "GET" &&
        resp.url().includes("/api/v1/users?") &&
        decodeURIComponent(resp.url()).includes(email) &&
        resp.ok()
    );
    await this.page
      .getByRole("textbox", { name: "Filter by email" })
      .fill(email);
    const body = await (await filtered).json();
    return Array.isArray(body?.data) ? body.data.length : 0;
  }

  async updateUser(username: string, firstName: string, lastName: string) {
    await this.page.getByText(username).click();
    await this.page
      .getByRole("textbox", { name: "First Name :" })
      .fill(firstName);
    await this.page
      .getByRole("textbox", { name: "Last Name :" })
      .fill(lastName);
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/users/") &&
        resp.status() === 200 &&
        resp.request().method() === "PATCH"
    );
  }

  async deleteUser(username: string) {
    await this.page
      .getByRole("row", { name: username })
      .getByRole("checkbox")
      .check();
    await this.removeButton.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/users/") &&
        resp.status() === 204 &&
        resp.request().method() === "DELETE"
    );
  }

  async refreshTable() {
    await this.refreshButton.click();
  }

  async createWifiNetwork(name: string) {
    await this.createPlusButton.click();
    await this.page.getByRole("textbox", { name: "* Name" }).click();
    await this.page.getByRole("textbox", { name: "* Name" }).fill(name);
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
  }

  async configureWifiSecurity(password: string, protocol: string = "WEP-PSK") {
    const securityDropdown = this.page
      .locator(".ant-select-selector")
      .filter({ hasText: "Select security protocol" });

    await securityDropdown.waitFor({ state: "visible" });

    await expect(
      securityDropdown.locator(
        'xpath=ancestor::div[@class[contains(., "ant-select")]]'
      )
    ).not.toHaveClass(/ant-select-disabled/);

    await securityDropdown.click();

    await this.page
      .locator(".ant-select-item-option-content")
      .filter({ hasText: protocol })
      .click();

    await this.page.getByRole("textbox", { name: "Password" }).fill(password);
    await this.saveButton.click();

    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks/") &&
        resp.status() === 200 &&
        resp.request().method() === "PATCH"
    );
  }

  async searchWifiByName(name: string) {
    await this.page.getByRole("textbox", { name: "Filter by name" }).click();
    await this.page.getByRole("textbox", { name: "Filter by name" }).fill(name);
  }

  async updateWifiNetwork(oldName: string, newName: string, newSsid: string) {
    await this.page.getByRole("link", { name: oldName }).click();
    await this.page.getByRole("textbox", { name: "* Name" }).click();
    await this.page.getByRole("textbox", { name: "* Name" }).click();
    await this.page.getByRole("textbox", { name: "* Name" }).fill(newName);
    await this.page.getByRole("textbox", { name: "* SSID" }).click();
    await this.page.getByRole("textbox", { name: "* SSID" }).fill(newSsid);
    await this.saveButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks/") &&
        resp.status() === 200 &&
        resp.request().method() === "PATCH"
    );
  }

  async deleteWifiNetwork(name: string) {
    await this.page.getByRole("row", { name }).getByLabel("").check();
    await this.removeButton.click();
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/wifi-networks/") &&
        resp.status() === 204 &&
        resp.request().method() === "DELETE"
    );
  }

  async createBundledAction(name: string) {
    await this.createPlusButton.click();
    await this.page.getByRole("textbox", { name: "* Name" }).click();
    await this.page.getByRole("textbox", { name: "* Name" }).fill(name);
    await this.okButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/device-actions") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
  }

  async addActionToBundledAction(actionType: string) {
    await this.addActionButton.click();
    await this.page.locator(".ant-select-selector").first().click();
    await this.page.getByText(actionType).click();
    await this.saveButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/device-actions/") &&
        resp.status() === 200 &&
        resp.request().method() === "PATCH"
    );
  }

  async toggleManufacturerVisibility(manufacturer: string) {
    const toggle = this.page
      .getByRole("listitem")
      .filter({ hasText: manufacturer })
      .getByRole("switch");
    await toggle.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v2/settings/") &&
        resp.status() === 200 &&
        resp.request().method() === "PATCH"
    );
  }

  async clickSortColumn(columnName: string, reps: number = 3) {
    const locator = this.page
      .locator("#app")
      .getByText(columnName, { exact: true });
    for (let i = 0; i < reps; i++) {
      await locator.click();
    }
  }
}
