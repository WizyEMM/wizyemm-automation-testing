import { Page, expect } from "@playwright/test";
import { SideMenu } from "../../components/sideMenu.component";
import { fleetLocators } from "./fleet.locators";

export class fleetManagementPage {
  readonly page: Page;
  private readonly sideMenu: SideMenu;
  private readonly loc: ReturnType<typeof fleetLocators>;

  constructor(page: Page) {
    this.page = page;
    this.sideMenu = new SideMenu(page);
    this.loc = fleetLocators(page);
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
    await this.loc.refreshButton.click();
  }

  async clickSortColumn(columnName: string, reps: number = 3) {
    const column = this.loc.sortColumn(columnName);
    for (let i = 0; i < reps; i++) {
      await column.click();
    }
  }

  async applyFilter(filterName: string, action: "check" | "uncheck") {
    await this.loc.filterButton.click();
    const menuItem = this.loc.filterMenuCheckbox(filterName);

    if (action === "check") {
      await menuItem.check();
    } else {
      await menuItem.uncheck();
    }

    await this.loc.okButton.click();
  }

  async resetFilter(cellName: string) {
    await this.loc.columnFilterButton(cellName).click();
    await this.loc.resetButton.click();
    await this.loc.okButton.click();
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
    await this.loc.smartLabelSelect.click();
    await this.loc.smartLabelSearchInput.fill(labelText);
    await this.loc.smartLabelOption(labelText).click();
  }

  async searchLocation(locationName: string) {
    const searchBox = this.loc.searchLocationInput;
    await searchBox.click();
    await searchBox.fill(locationName);
    await searchBox.press("Enter");
  }

  async openSideMenuAndSelectLabel(labelText: string) {
    await this.loc.sideMenuToggle.click();
    await this.loc.sideMenuDialog.waitFor({ state: "visible" });

    const combobox = this.loc.sideMenuLabelSelect;
    const currentText = await combobox.textContent();
    if (currentText?.includes(labelText)) {
      console.log(`Label "${labelText}" is already selected`);
      return;
    }
    await combobox.click();
    const searchInput = this.loc.sideMenuLabelSearchInput;
    await searchInput.fill(labelText);

    await searchInput.press("Enter");
  }

  async applyColumnFilter(
    cellName: string,
    filterName: string,
    action: "check" | "uncheck"
  ) {
    await this.loc.columnFilterButton(cellName).click();
    const menuItem = this.loc.filterMenuCheckbox(filterName);

    if (action === "check") {
      await menuItem.check();
    } else {
      await menuItem.uncheck();
    }

    await this.loc.okButton.click();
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
    await this.loc.createButton.click();
    await this.loc.wifiNameInput.fill(wifiName);
    const created = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/wifi-networks") && resp.request().method() === "POST"
    );
    await this.loc.okButton.click();
    const response = await created;
    expect(response.status(), `Create Wi-Fi network "${wifiName}": ${await response.text()}`).toBe(201);
  }

  async searchWifiByName(name: string): Promise<void> {
    await this.loc.wifiSearchInput.fill(name);
    await this.page.keyboard.press("Enter");
  }

  /** Cleanup: deletes the Wi-Fi network with this exact name if it exists. Ticks only that row, never "select all". */
  async deleteWiFiNetworkIfExists(wifiName: string): Promise<void> {
    await this.navigateToWifiNetworks();
    await this.searchWifiByName(wifiName);
    const row = this.loc.rowWithText(wifiName);
    const found = await row.first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (!found) return;

    await row.first().getByRole("checkbox").check();
    const deleted = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/wifi-networks/") && resp.request().method() === "DELETE"
    );
    await this.loc.removeButton.click();
    await this.loc.okButton.click();
    expect([200, 204]).toContain((await deleted).status());
  }

  /** Creates a red device label linked to a Wi-Fi network. */
  async createLabel(labelName: string, wifiName: string): Promise<void> {
    const { newLabel } = this.loc;
    await this.navigateToAndroidDeviceList();
    // Opens a menu with Create and Edit/Delete.
    await this.loc.manageLabelsButton.click();
    await this.loc.createButton.click();
    await expect(newLabel.dialog).toBeVisible();
    await newLabel.nameInput.fill(labelName);
    await newLabel.color("Red").click();

    // The unique name filters the list to one option; Enter picks it and closes the
    // list, which otherwise covers the OK button.
    await newLabel.wifiSelect.fill(wifiName);
    await expect(newLabel.wifiOption(wifiName)).toBeVisible();
    await newLabel.wifiSelect.press("Enter");
    await expect(newLabel.wifiSelect).toHaveAttribute("aria-expanded", "false");
    await expect(newLabel.selectedWifi(wifiName)).toBeVisible();

    const created = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v2/labels") && resp.request().method() === "POST"
    );
    await newLabel.okButton.click();
    const response = await created;
    expect(response.status(), `Create label "${labelName}": ${await response.text()}`).toBe(201);
  }

  /** Cleanup: deletes the label with this exact name if it exists. Ticks only that row, never "select all". */
  async deleteLabelIfExists(labelName: string): Promise<void> {
    const { manageLabels } = this.loc;
    await this.navigateToAndroidDeviceList();
    await this.loc.manageLabelsButton.click();
    await this.loc.editDeleteLabelsButton.click();
    await expect(manageLabels.dialog).toBeVisible();

    const searched = this.page.waitForResponse(
      (resp) => resp.url().includes("/api/v2/labels") && resp.request().method() === "GET"
    );
    await manageLabels.searchInput.fill(labelName);
    await this.page.keyboard.press("Enter");
    await searched;

    const row = manageLabels.rowWithText(labelName);
    const found = await row.first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (found) {
      await row.first().getByRole("checkbox").check();
      const deleted = this.page.waitForResponse(
        (resp) => resp.url().includes("/api/v2/labels/") && resp.request().method() === "DELETE"
      );
      await manageLabels.removeButton.click();
      await this.loc.okButton.click();
      expect([200, 204]).toContain((await deleted).status());
    }
    await manageLabels.closeButton.click();
    await expect(manageLabels.dialog).toBeHidden();
  }
}
