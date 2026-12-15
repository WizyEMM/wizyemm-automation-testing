import { Page, Locator, expect } from "@playwright/test";
import { SideMenu } from "../../components/sideMenu.component";

export class fleetManagementPage {
  readonly page: Page;
  private readonly sideMenu: SideMenu;

  private readonly refreshButton: Locator;
  private readonly filterButton: Locator;
  private readonly controlButton: Locator;
  private readonly okButton: Locator;
  private readonly resetButton: Locator;
  private readonly applyButton: Locator;
  private readonly createButton: Locator;
  private readonly removeButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sideMenu = new SideMenu(page);

    this.refreshButton = page.getByRole("button", { name: "Refresh" });
    this.filterButton = page.getByRole("button", { name: "filter" });
    this.controlButton = page.getByRole("button", { name: "control" });
    this.okButton = page.getByRole("button", { name: "OK" });
    this.resetButton = page.getByRole("button", { name: "Reset" });
    this.applyButton = page.getByRole("button", { name: "Apply" });
    this.createButton = page.getByRole("button", { name: "Create" });
    this.removeButton = page.getByRole("button", { name: "Remove" });
  }

  async navigateToApplicationLogs() {
    await this.sideMenu.open({ group: "Fleet Management", link: "Application Logs", path: "/devices/manage/logs" });
  }

  async navigateToGeolocation() {
    await this.sideMenu.open({ group: "Fleet Tracking", link: "Geolocation", path: "/devices/track/map" });
  }

  async navigateToGeofencing() {
    await this.sideMenu.open({ group: "Fleet Tracking", link: "Geofencing", path: "/devices/track/geofencing" });
  }

  async navigateToWifiNetworks() {
    await this.sideMenu.open({ group: "Configuration", link: "Wi-Fi Networks", path: "/config/wifi" });
  }

  async navigateToAndroidDeviceList() {
    await this.sideMenu.open({ group: "Fleet Management", link: "Android Device List", path: "/devices/manage/list" });
  }

  async clickRefresh() {
    await this.refreshButton.click();
  }

  async clickSortColumn(columnName: string, reps: number = 3) {
    const locator = this.page
      .locator("#app")
      .getByText(columnName, { exact: true });
    for (let i = 0; i < reps; i++) {
      await locator.click();
    }
  }

  async applyFilter(filterName: string, action: "check" | "uncheck") {
    await this.filterButton.click();
    const menuItem = this.page
      .getByRole("menuitem", { name: filterName })
      .getByLabel("");

    if (action === "check") {
      await menuItem.check();
    } else {
      await menuItem.uncheck();
    }

    await this.okButton.click();
  }

  async resetFilter(cellName: string) {
    await this.page
      .getByRole("columnheader", { name: cellName })
      .getByRole("button")
      .click();
    await this.resetButton.click();
    await this.okButton.click();
  }

  async sortApplicationLogsColumns(columns: string[]) {
    for (const column of columns) {
      await this.clickSortColumn(column);
    }
  }

  async applyApplicationLogFilters(
    filters: Array<{ name: string; action: "check" | "uncheck" }>
  ) {
    for (const filter of filters) {
      await this.applyFilter(filter.name, filter.action);
    }
  }

  async selectSmartLabel(labelText: string) {
    await this.page.locator(".ant-select-show-search").click();

    await this.page
      .locator(
        ".ant-select-show-search input.ant-select-selection-search-input"
      )
      .fill(labelText);

    await this.page
      .locator(".ant-select-item")
      .filter({ hasText: labelText })
      .click();
  }

  async searchLocation(locationName: string) {
    const searchBox = this.page.getByRole("textbox", {
      name: "Search location",
    });
    await searchBox.click();
    await searchBox.fill(locationName);
    await searchBox.press("Enter");
  }

  async openSideMenuAndSelectLabel(labelText: string) {
    await this.page.getByRole("button", { name: "menu-unfold" }).click();

    const dialog = this.page.getByRole("dialog");
    await dialog.waitFor({ state: "visible" });

    const combobox = dialog.getByRole("combobox");

    const currentText = await combobox.textContent();
    if (currentText?.includes(labelText)) {
      console.log(`Label "${labelText}" is already selected`);
      return;
    }
    await combobox.click();
    const searchInput = dialog.locator(
      "input[type='search'], input.ant-select-selection-search-input"
    );
    await searchInput.fill(labelText);

    await searchInput.press("Enter");
  }

  async applyColumnFilter(
    cellName: string,
    filterName: string,
    action: "check" | "uncheck"
  ) {
    await this.page
      .getByRole("columnheader", { name: cellName })
      .getByRole("button")
      .click();
    const menuItem = this.page
      .getByRole("menuitem", { name: filterName })
      .getByLabel("");

    if (action === "check") {
      await menuItem.check();
    } else {
      await menuItem.uncheck();
    }

    await this.okButton.click();
  }

  async applyMultipleColumnFilters(
    cellName: string,
    filters: Array<{ name: string; action: "check" | "uncheck" }>
  ) {
    for (const filter of filters) {
      await this.applyColumnFilter(cellName, filter.name, filter.action);
    }
  }

  async createWiFiNetwork(wifiName: string): Promise<void> {
    await this.navigateToWifiNetworks();
    await this.createButton.click();
    await this.page.locator("#name").fill(wifiName);
    const created = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/wifi-networks") && resp.request().method() === "POST"
    );
    await this.okButton.click();
    const response = await created;
    expect(response.status(), `Create Wi-Fi network "${wifiName}": ${await response.text()}`).toBe(201);
  }

  async searchWifiByName(name: string): Promise<void> {
    await this.page
      .locator("#tableWifiNetworksColumns-search-input")
      .fill(name);
    await this.page.keyboard.press("Enter");
  }

  /** Cleanup: deletes the Wi-Fi network with this exact name if it exists. Ticks only that row, never "select all". */
  async deleteWiFiNetworkIfExists(wifiName: string): Promise<void> {
    await this.navigateToWifiNetworks();
    await this.searchWifiByName(wifiName);
    const row = this.page.getByRole("row").filter({ hasText: wifiName });
    const found = await row.first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (!found) return;

    await row.first().getByRole("checkbox").check();
    const deleted = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/wifi-networks/") && resp.request().method() === "DELETE"
    );
    await this.removeButton.click();
    await this.okButton.click();
    expect([200, 204]).toContain((await deleted).status());
  }

  /** Creates a red device label linked to a Wi-Fi network. */
  async createLabel(labelName: string, wifiName: string): Promise<void> {
    await this.navigateToAndroidDeviceList();
    // Opens a menu with Create and Edit/Delete.
    await this.page.getByRole("button", { name: "Manage Labels" }).click();
    await this.createButton.click();
    const dialog = this.page.getByRole("dialog", { name: "New Label" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox", { name: "Name" }).fill(labelName);
    await dialog.getByText("Red", { exact: true }).click();

    // The unique name filters the list to one option; Enter picks it and closes the
    // list, which otherwise covers the OK button. Options show as "name (ssid)".
    const wifiSelector = dialog.getByRole("combobox");
    await wifiSelector.fill(wifiName);
    await expect(this.page.getByText(`${wifiName} (${wifiName})`, { exact: true })).toBeVisible();
    await wifiSelector.press("Enter");
    await expect(wifiSelector).toHaveAttribute("aria-expanded", "false");
    await expect(dialog.getByTitle(`${wifiName} (${wifiName})`)).toBeVisible();

    const created = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v2/labels") && resp.request().method() === "POST"
    );
    await dialog.getByRole("button", { name: "OK" }).click();
    const response = await created;
    expect(response.status(), `Create label "${labelName}": ${await response.text()}`).toBe(201);
  }

  /** Cleanup: deletes the label with this exact name if it exists. Ticks only that row, never "select all". */
  async deleteLabelIfExists(labelName: string): Promise<void> {
    await this.navigateToAndroidDeviceList();
    await this.page.getByRole("button", { name: "Manage Labels" }).click();
    await this.page.getByRole("button", { name: "Edit/Delete" }).click();
    const dialog = this.page.getByRole("dialog", { name: "Manage Labels" });
    await expect(dialog).toBeVisible();

    const searched = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v2/labels") && resp.request().method() === "GET"
    );
    await dialog.getByRole("textbox").first().fill(labelName);
    await this.page.keyboard.press("Enter");
    await searched;

    const row = dialog.getByRole("row").filter({ hasText: labelName });
    const found = await row.first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (found) {
      await row.first().getByRole("checkbox").check();
      const deleted = this.page.waitForResponse(
        (resp) => resp.url().includes("/api/v2/labels/") && resp.request().method() === "DELETE"
      );
      await dialog.getByRole("button", { name: "Remove" }).click();
      await this.okButton.click();
      expect([200, 204]).toContain((await deleted).status());
    }
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(dialog).toBeHidden();
  }
}
