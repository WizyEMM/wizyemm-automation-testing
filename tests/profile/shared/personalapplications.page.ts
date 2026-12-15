import { Page, Locator, expect } from "@playwright/test";

export class PersonalAppsPage {
  readonly page: Page;

  private readonly personalAppsTab: Locator;
  private readonly okButton: Locator;
  private readonly yesButton: Locator;
  private readonly saveButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.personalAppsTab = page.getByRole("tab", { name: "Personal Apps" });
    this.okButton = page.getByRole("button", { name: "OK" });
    this.yesButton = page.getByRole("button", { name: "Yes" });
    this.saveButton = page.getByRole("button", { name: "Save" });
  }

  async navigateToPersonalAppsTab(): Promise<void> {
    await this.personalAppsTab.click();
  }

  /** The mode picker under "Mode Selection" shows the selected mode as its title. */
  private async getModeSelect(modes: string[]): Promise<{ mode: string; select: Locator }> {
    const visible = modes.map((mode) => this.page.getByTitle(mode, { exact: true }).first());
    await expect(visible.reduce((a, b) => a.or(b))).toBeVisible();
    for (let i = 0; i < modes.length; i++) {
      if (await visible[i].isVisible()) return { mode: modes[i], select: visible[i] };
    }
    throw new Error(`None of the modes is selected: ${modes.join(", ")}`);
  }

  async getCurrentPlayStoreMode(modes: string[]): Promise<string> {
    return (await this.getModeSelect(modes)).mode;
  }

  async selectPlayStoreMode(mode: string, modes: string[]): Promise<void> {
    const { select } = await this.getModeSelect(modes);
    await select.click();
    await this.page.getByTitle(mode, { exact: true }).last().click();
    await this.yesButton.click();
  }

  async cyclePlayStoreMode(modes: string[]): Promise<string> {
    const currentMode = await this.getCurrentPlayStoreMode(modes);
    const currentIndex = modes.indexOf(currentMode);
    const nextMode = modes[(currentIndex + 1) % modes.length];

    await this.selectPlayStoreMode(nextMode, modes);
    await this.saveButton.click();
    await this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/") &&
        (resp.status() === 200 || resp.status() === 204) &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT")
    );

    return nextMode;
  }

  async cycleAllPlayStoreModes(modes: string[]): Promise<string[]> {
    const results: string[] = [];

    for (let i = 0; i < modes.length; i++) {
      const nextMode = await this.cyclePlayStoreMode(modes);
      results.push(nextMode);
    }

    return results;
  }

  async saveChanges(): Promise<void> {
    await this.saveButton.click();
  }

  async confirmAction(): Promise<void> {
    await this.okButton.click();
  }

  async confirmWithYes(): Promise<void> {
    await this.yesButton.click();
  }
}
