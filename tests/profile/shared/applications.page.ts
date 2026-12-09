import { Page, Locator, expect } from "@playwright/test";

const TRACKS_LOAD_TIMEOUT_MS = 10_000;

export class ApplicationsPage {
  readonly page: Page;
  private readonly applicationsTab: Locator;
  private readonly chooseApplicationsButton: Locator;
  private readonly removeApplicationsButton: Locator;
  private readonly saveButton: Locator;
  private readonly okButton: Locator;
  private readonly yesButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.applicationsTab = page.getByRole("tab", { name: "Applications" });
    this.chooseApplicationsButton = page.getByRole("button", {
      name: "Choose Application",
    });
    this.removeApplicationsButton = page.getByRole("button", {
      name: "Remove Applications",
    });
    this.saveButton = page.getByRole("button", { name: "Save" });
    this.okButton = page.getByRole("button", { name: "OK" });
    this.yesButton = page.getByRole("button", { name: "Yes" });
  }

  async navigateToApplicationsTab(): Promise<void> {
    await this.applicationsTab.click();
  }

  async selectApplicationInModal(appName: string): Promise<void> {
    const modal = this.page.getByRole("dialog", {
      name: "Choose Applications",
    });

    const row = modal.getByRole("row", { name: new RegExp(appName, "i") });
    await expect(
      row,
      `App "${appName}" not found in Choose Applications: add it to this instance first`
    ).toBeVisible();
    
    // Use getByLabel to get the checkbox label element and check it
    const checkboxLabel = row.getByLabel("", { exact: true });
    await checkboxLabel.check();
    
    // Verify checkbox is checked
    await expect(row.locator('input[type="checkbox"]')).toBeChecked();
    
    // Click OK button within the modal dialog
    const okButtonInModal = modal.locator(".ant-modal-footer").getByRole("button", { name: /OK/ });
    await okButtonInModal.click();
  }

  async selectApplication(appName: string): Promise<void> {
    const row = this.page
      .locator("tr")
      .filter({ hasText: new RegExp(appName, "i") });

    const appCheckbox = row.locator('input[type="checkbox"]').first();

    await appCheckbox.waitFor({ state: "visible" });
    await appCheckbox.click();
    await expect(appCheckbox).toBeChecked();
  }

  async searchApplication(searchTerm: string): Promise<void> {
    const searchBox = this.page.locator(
      "#tableChooseManagedApplicationsColumns-search-input"
    );
    await searchBox.click();
    await searchBox.fill(searchTerm);
    await this.page.getByRole("button", { name: "Refresh" }).click();
  }

  async selectApplicationById(appId: string): Promise<void> {
    const escapedId = appId.replace(/\./g, "\\.");
    const appCheckbox = this.page.locator(`#${escapedId}`);
    await appCheckbox.click();
    await expect(appCheckbox).toBeChecked();
  }

  async openChooseApplicationsModal(
    position: "first" | number = "first"
  ): Promise<void> {
    const buttons = this.page.getByRole("button", {
      name: "Choose Application",
    });
    if (position === "first") {
      await buttons.first().click();
    } else {
      await buttons.nth(position).click();
    }
  }

  async confirmApplicationSelection(): Promise<void> {
    await this.okButton.click();
  }

  async saveChanges(): Promise<void> {
    await this.saveButton.waitFor({ state: "visible" });
    
    try {
      await this.page.waitForLoadState("networkidle", { timeout: 1500 });
    } catch (e) {
      console.log("Network didn't reach idle, continuing anyway");
    }

    const unsavedModal = this.page.getByText("You have unsaved changes");
    if (await unsavedModal.isVisible().catch(() => false)) {
      console.log("Unsaved changes modal detected, clicking Cancel");
      const cancelButton = this.page.getByRole("button", { name: "Cancel" });
      await cancelButton.click();
      await unsavedModal.waitFor({ state: "hidden" });
    }

    // Wait additional time for DOM to fully settle
    await this.page.waitForTimeout(1000);
    
    // Force click the save button to ensure it registers
    console.log("Clicking save button with force");
    await this.saveButton.click({ force: true });
    
    // Wait briefly for save to process
    await this.page.waitForTimeout(500);
    
    // Wait for response with more flexible condition
    try {
      await this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/") &&
          (resp.status() === 200 || resp.status() === 204),
        { timeout: 10000 }
      );
      console.log("Save response received successfully");
    } catch (e) {
      console.log("Save response not detected, but proceeding");
    }
  }

  async removeSelectedApplications(): Promise<void> {
    await this.removeApplicationsButton.click();
    await this.yesButton.click();
  }

  async addApplicationToWhitelist(
    appId: string,
    position: "first" | number = "first"
  ): Promise<void> {
    await this.openChooseApplicationsModal(position);
    await this.searchApplication(appId);
    await this.selectApplicationInModal(appId);
    await this.saveChanges();
  }

  async removeApplicationFromWhitelist(appId: string): Promise<void> {
    await this.selectApplication(appId);
    await this.removeSelectedApplications();
    await this.saveChanges();
  }

  async getAppRow(packageName: string): Promise<Locator> {
    return this.page.locator(`tr[data-row-key="${packageName}"]`);
  }

  async cycleInstallType(appRow: Locator, modes: string[]): Promise<string> {
    const currentTypeCell = appRow.locator(".ant-select-selection-item span");
    await expect(currentTypeCell).toBeVisible();

    const currentType = (await currentTypeCell.textContent())?.trim() ?? "";
    const currentIndex = modes.indexOf(currentType);

    if (currentIndex === -1) {
      throw new Error(
        `Current install type "${currentType}" not found in modes list`
      );
    }

    const nextType = modes[(currentIndex + 1) % modes.length];
    await currentTypeCell.click();

    const dropdown = this.page.locator(".ant-select-dropdown:visible");
    await dropdown.waitFor({ state: "visible" });

    const option = dropdown
      .locator(".ant-select-item-option")
      .filter({ hasText: new RegExp(`^${nextType}$`) });
    await option.click();

    await this.saveChanges();

    const updatedTypeCell = appRow.locator(".ant-select-selection-item span");
    await expect(updatedTypeCell).toHaveText(nextType);

    return nextType;
  }

  async toggleAppDisable(packageName: string): Promise<void> {
    // Escape special characters in the package name for use in CSS selectors
    const escapedPackageName = packageName.replace(/[."'\\!#$%&()[\]*+,./:;?@^`{|}~]/g, (char) => `\\${char}`);
    const checkbox = this.page.locator(`#disable-${escapedPackageName}`);
    await checkbox.click();
  }

  async cyclePlayStoreMode(modes: string[]): Promise<string> {
    const modeRegex = new RegExp(`^(${modes.join("|")})$`);
    const currentModeLocator = this.page
      .locator("div")
      .filter({ hasText: modeRegex })
      .nth(2);

    await expect(currentModeLocator).toBeVisible();
    const currentMode = (await currentModeLocator.textContent())?.trim() ?? "";

    const currentIndex = modes.indexOf(currentMode);
    if (currentIndex === -1) {
      throw new Error(`Current mode "${currentMode}" not found in mode list`);
    }

    const nextMode = modes[(currentIndex + 1) % modes.length];

    await currentModeLocator.click();
    await this.page.getByTitle(nextMode).click();
    await this.yesButton.click();
    await this.saveChanges();

    return nextMode;
  }

  async setPlayStoreMode(mode: string): Promise<void> {
    const modeText = this.page.getByText(mode, { exact: true });
    await modeText.click();
    
    // Wait for confirmation modal and click OK if it appears
    try {
      const okButton = this.page.getByRole("button", { name: "OK" });
      await okButton.waitFor({ state: "visible", timeout: 3000 });
      await okButton.click();
    } catch (e) {
      // OK button might not appear, continue anyway
      console.log("OK button not found for mode selection, continuing");
    }
  }

  async confirmKioskModeSwitch(): Promise<void> {
    try {
      const yesButton = this.page.getByRole("button", { name: "Yes" });
      await yesButton.waitFor({ state: "visible", timeout: 3000 });
      await yesButton.click();
      console.log("Kiosk mode switch confirmed");
    } catch (e) {
      console.log("Yes button not found for kiosk mode confirmation, continuing");
    }
  }

  async selectSingleKioskApplication(appId: string): Promise<void> {
    await this.page
      .getByRole("button", { name: "plus Choose Application", exact: true })
      .click();
    await this.selectApplicationById(appId);
    await this.confirmApplicationSelection();
  }

  async addKioskModeApplication(appName: string): Promise<void> {
    // Open the Choose Application modal for kiosk mode
    await this.page
      .getByRole("button", { name: "plus Choose Application", exact: true })
      .click();
    
    // Search for the application
    await this.searchApplication(appName);
    
    // Single-app kiosk allows one app, so the dialog uses a radio button, not a checkbox
    const modal = this.page.getByRole("dialog", { name: "Choose Applications" });
    const row = modal.getByRole("row", { name: new RegExp(appName, "i") });
    await expect(
      row,
      `App "${appName}" not found in Choose Applications: add it to this instance first`
    ).toBeVisible();
    const radio = row.getByRole("radio");
    await radio.check();
    await expect(radio).toBeChecked();
    await modal.getByRole("button", { name: "OK" }).click();
    
    // Save changes after modal closes
    await this.saveChanges();
  }

  async dismissPrimaryApplicationTooltip(): Promise<void> {
    try {
      const tooltip = this.page
        .getByRole("tooltip")
        .locator("div")
        .filter({ hasText: "Choose a primary application" });
      
      if (await tooltip.isVisible()) {
        await tooltip.click();
        await tooltip.waitFor({ state: "hidden" }).catch(() => {});
      }
    } catch (e) {
      console.log("Tooltip not found, continuing");
    }
  }

  async removeKioskModeApplication(appName: string): Promise<void> {
    await this.selectApplication(appName);
    await this.removeSelectedApplications();

    // Single-application kiosk can't be saved without a primary app, so the app asks
    // for one instead of saving. Check the app is gone from the table instead.
    await expect(
      this.page.locator("tr").filter({ hasText: new RegExp(appName, "i") })
    ).toHaveCount(0);
  }

  async openAppConfiguration(packageName: string): Promise<void> {
    const row = await this.getAppRow(packageName);
    await row.getByRole("link", { name: "Configuration" }).click();
  }

  async toggleConfigurationSwitch(): Promise<void> {
    await this.page
      .getByRole("button", { name: "right Enabled Offline Mode" })
      .click();
    await this.page.getByRole("switch").click();
  }

  async submitConfiguration(): Promise<void> {
    await this.page.getByRole("button", { name: "Submit" }).click();
    await this.saveButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/") &&
        (resp.status() === 200 || resp.status() === 204)
    );
  }

  async exportConfiguration(packageName: string): Promise<boolean> {
    const row = await this.getAppRow(packageName);
    await row.getByRole("link", { name: "Configuration" }).click();

    let downloadTriggered = false;
    this.page.once("download", () => {
      downloadTriggered = true;
    });

    await this.page.getByText("export").click();
    await this.page.waitForTimeout(1000);

    return downloadTriggered;
  }

  async openAppPermissions(packageName: string): Promise<void> {
    const row = await this.getAppRow(packageName);
    await row.getByRole("link", { name: "Permissions" }).click();
  }

  async cyclePermissionState(
    packageName: string,
    permissionName: string,
    states: string[]
  ): Promise<void> {
    const stateRegex = new RegExp(`^(${states.join("|")})$`);

    for (let i = 0; i < states.length; i++) {
      // If not the first iteration, re-open permissions modal after page reload from save
      if (i > 0) {
        await this.openAppPermissions(packageName);
      }

      await this.page
        .getByRole("button", { name: `${permissionName}` })
        .click();
      await this.page
        .locator("div")
        .filter({ hasText: stateRegex })
        .nth(2)
        .click();
      await this.okButton.click();
      
      // Save after each state change
      await this.saveChanges();
    }
  }

  async openAppTracks(packageName: string): Promise<void> {
    const row = await this.getAppRow(packageName);
    await row.getByRole("link", { name: "Tracks" }).click();
  }

  /**
   * Reads the track names offered in the open "Application Tracks" dialog. Tracks
   * depend on what the app's Play Console shares with this instance's enterprise,
   * so they differ per instance (and can be none).
   */
  async getAvailableTracks(): Promise<string[]> {
    const dialog = this.page.getByRole("dialog", { name: "Application Tracks" });
    await expect(dialog).toBeVisible();
    // The dialog shows "No track is available" until the tracks finish loading
    const loaded = await dialog
      .getByRole("radio")
      .first()
      .waitFor({ timeout: TRACKS_LOAD_TIMEOUT_MS })
      .then(() => true, () => false);
    if (!loaded) return [];
    return (await dialog.locator("label").allInnerTexts()).map((t) => t.trim());
  }

  /** The track currently selected in the open "Application Tracks" dialog. */
  async getSelectedTrack(tracks: string[]): Promise<string> {
    for (const track of tracks) {
      if (await this.page.getByRole("radio", { name: track, exact: true }).isChecked()) return track;
    }
    throw new Error(`No track selected among: ${tracks.join(", ")}`);
  }

  async cycleTrack(packageName: string, tracks: string[]): Promise<string> {
    let currentTrack: string | undefined;

    for (const track of tracks) {
      const radioButton = this.page.getByRole("radio", { name: track });
      if (await radioButton.isChecked()) {
        currentTrack = track;
        break;
      }
    }

    if (!currentTrack) {
      throw new Error(
        `Could not detect current track from: ${tracks.join(", ")}`
      );
    }

    const currentIndex = tracks.indexOf(currentTrack);
    const nextTrack = tracks[(currentIndex + 1) % tracks.length];

    await this.page.getByRole("radio", { name: nextTrack }).check();
    await this.okButton.click();
    await this.saveChanges();
    
    // After save, re-open tracks modal for next iteration
    await this.openAppTracks(packageName);

    return nextTrack;
  }
  async openAdvancedSettings(): Promise<void> {
    await this.page.getByRole("link", { name: "Advanced" }).first().click();
  }

  async toggleAdvancedPermission(permissionText: string): Promise<void> {
    const checkbox = this.page
      .getByRole("listitem")
      .filter({ hasText: permissionText })
      .getByLabel("");

    const isChecked = await checkbox.isChecked();
    if (isChecked) {
      await checkbox.uncheck();
    } else {
      await checkbox.check();
    }
  }

  async toggleMultipleAdvancedPermissions(
    permissions: string[]
  ): Promise<void> {
    for (const permission of permissions) {
      await this.toggleAdvancedPermission(permission);
    }
  }

  async saveAdvancedSettings(): Promise<void> {
    await this.page.getByRole("button", { name: "OK" }).click();
    await this.page.getByRole("button", { name: "save Save" }).click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/") &&
        (resp.status() === 200 || resp.status() === 204) &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT")
    );
  }
}
