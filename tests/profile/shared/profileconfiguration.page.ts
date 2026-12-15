import { Page, Locator, expect } from "@playwright/test";

export class ConfigurationPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  private async clickByRole(
    role: "button" | "link" | "tab",
    name: string
  ): Promise<void> {
    await this.page.getByRole(role, { name }).click();
  }

  /**
   * Starts waiting for the profile page to reload its data. It re-reads the
   * profile and then its QR code after it opens and after each save, and the
   * form resets to the saved values when that lands. Call before the action
   * that triggers the reload, then await the result before the next change.
   * Resolves after 15s if no reload comes, so a missing reload never hangs a test.
   */
  waitForProfileReload(): Promise<void> {
    return this.page
      .waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/qrcodes/") &&
          resp.request().method() === "GET",
        { timeout: 15_000 }
      )
      .then(
        () => undefined,
        () => undefined
      );
  }

  /** Clicks the save button and waits for the profile update it sends. */
  private async saveAndWaitForUpdate(
    saveButton: Locator,
    timeout?: number
  ): Promise<void> {
    // Start waiting before the click, or a fast response is missed
    const updated = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles/") &&
        (resp.status() === 200 || resp.status() === 204) &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT"),
      { timeout }
    );
    const reloaded = this.waitForProfileReload();
    await saveButton.click();
    await updated;
    await reloaded;
  }
  async searchAndSelectProfile(profileName: string): Promise<void> {
    await this.page
      .locator('input[placeholder*="Filter by"][placeholder*="name"]')
      .fill(profileName);
    await this.page.getByRole("button", { name: "Refresh" }).click();

    const row = this.page.getByRole("row", { name: profileName }).first();
    await row.locator("a").first().click();
    await expect(this.page).toHaveURL(
      /\/profiles\/[a-zA-Z0-9-]+\/(policies|personal-policies)/
    );

    await this.page.locator('[id$="-tab-config"]').click();
  }

  async navigateToConfiguration(): Promise<void> {
    await this.clickByRole("tab", "Configuration");
  }

  async navigateToAdvancedFeatures(): Promise<void> {
    await this.clickByRole("tab", "Advanced Features");
  }

  async navigateToSecuritySettings(): Promise<void> {
    await this.clickByRole("tab", "Security Settings");
  }

  async toggleSwitch(
    policyName: string,
    buttonName: string = "Save"
  ): Promise<void> {
    const switchLocator = this.getSwitchLocator(policyName);
    const saveButton = this.page.getByRole("button", { name: buttonName });

    await expect(switchLocator).toBeVisible();
    const target = String(
      (await switchLocator.getAttribute("aria-checked")) !== "true"
    );

    // A freshly opened profile can still be loading; when it finishes, the form
    // resets and drops the change, so Save sends nothing. Set it again and retry.
    await expect(async () => {
      if ((await switchLocator.getAttribute("aria-checked")) !== target) {
        await switchLocator.click();
      }
      await expect(switchLocator).toHaveAttribute("aria-checked", target);
      await this.saveAndWaitForUpdate(saveButton, 10_000);
    }).toPass({ timeout: 40_000 });
  }

  getSwitchLocator(policyName: string): Locator {
    return this.page
      .getByRole("listitem")
      .filter({ hasText: policyName })
      .getByRole("switch");
  }

  async isSwitchEnabled(policyName: string): Promise<boolean> {
    const switchLocator = this.getSwitchLocator(policyName);
    const ariaChecked = await switchLocator.getAttribute("aria-checked");
    return ariaChecked === "true";
  }

  async ensureSwitchEnabled(policyName: string): Promise<void> {
    const isEnabled = await this.isSwitchEnabled(policyName);
    if (!isEnabled) {
      await this.toggleSwitch(policyName);
    }
  }

  async cycleDropdown(
    rowText: string,
    modes: string[],
    options: { container: string; inner: string }
  ): Promise<string> {
    const normalizeMode = (mode: string): string => {
      return mode.replace(/\s*\(deprecated\)$/i, "").trim();
    };

    const escapeRegex = (str: string): string => {
      return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    };

    const selectorLocator = this.page
      .locator(options.container, {
        has: this.page.getByText(rowText, { exact: true }),
      })
      .locator(options.inner);

    await expect(selectorLocator).toBeVisible();

    const rawText = (await selectorLocator.textContent())?.trim() ?? "";
    const currentMode = normalizeMode(rawText);
    const currentIndex = modes.indexOf(currentMode);
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + 1) % modes.length;
    const nextMode = modes[nextIndex];

    const nextModePattern = new RegExp(
      `^${escapeRegex(nextMode)}(\\s*\\(deprecated\\))?$`,
      "i"
    );
    const dropdown = this.page.locator(".ant-select-dropdown:visible");
    const optionLocator = dropdown
      .locator(".ant-select-item-option")
      .filter({ hasText: nextModePattern });
    const saveButton = this.page.getByRole("button", { name: "Save" });

    // The profile reloads its data after opening and after each save; when it
    // lands, the form resets and drops the choice, so Save sends nothing.
    // Choose it again and retry.
    await expect(async () => {
      const shown = normalizeMode(
        (await selectorLocator.textContent())?.trim() ?? ""
      );
      if (shown !== nextMode) {
        await selectorLocator.click();
        await dropdown.waitFor({ state: "visible" });
        await optionLocator.first().click();
      }
      await expect(selectorLocator).toHaveText(nextModePattern);
      await this.saveAndWaitForUpdate(saveButton, 10_000);
    }).toPass({ timeout: 40_000 });

    return nextMode;
  }

  async getCurrentDropdownValue(rowText: string): Promise<string> {
    const currentModeElement = await this.page
      .locator("li.ant-list-item")
      .filter({ hasText: rowText })
      .locator(".ant-select-selector");

    const currentModeText = await currentModeElement.textContent();
    return currentModeText?.trim() ?? "";
  }

  async setupKeyguardConfiguration(): Promise<void> {
    await this.clickByRole("button", "Set up Keyguard Configuration");

    const switchLocator = this.page
      .getByRole("listitem")
      .filter({ hasText: "Disable all customizations" })
      .getByRole("switch");

    await switchLocator.click();
    await this.clickByRole("button", "OK");
    await this.saveAndWaitForUpdate(
      this.page.getByRole("button", { name: "Save" })
    );
  }

  async addFactoryResetProtectionEmail(email: string): Promise<void> {
    await this.page.locator(".ant-select-selection-overflow").click();
    await this.page
      .locator(".ant-select-selection-search-input:not([readonly])")
      .fill(email);
    await this.page
      .locator(".ant-select-selection-search-input:not([readonly])")
      .press("Enter");

    await this.saveAndWaitForUpdate(
      this.page.getByRole("button", { name: "save Save" })
    );
  }

  async incrementPasswordInputs(): Promise<void> {
    await this.page
      .getByRole("listitem")
      .filter({ hasText: "Password History LengthNumber" })
      .getByLabel("Increase Value")
      .click();

    await this.page
      .getByRole("listitem")
      .filter({ hasText: "Maximum failed passwords for" })
      .getByLabel("Increase Value")
      .click();

    await this.page
      .getByRole("button", { name: "Increase Value" })
      .nth(2)
      .click();
    await this.page
      .getByRole("button", { name: "Increase Value" })
      .nth(3)
      .click();
  }

  async togglePasswordQualityRadio(): Promise<void> {
    await this.page
      .locator(
        ".ant-radio-button-wrapper:not(.ant-radio-button-wrapper-checked)"
      )
      .first()
      .click();

    const checkedCount = await this.page
      .locator(".ant-radio-button-wrapper-checked")
      .count();
    expect(checkedCount).toBeGreaterThanOrEqual(1);
  }
}
