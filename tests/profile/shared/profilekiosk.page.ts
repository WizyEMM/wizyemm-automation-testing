import { Page, Locator, expect } from "@playwright/test";
import { ProfileForm } from "../../../components/profileForm.component";

const TRACKS_LOAD_TIMEOUT_MS = 10_000;

export class KioskPage {
  readonly page: Page;
  private readonly form: ProfileForm;

  constructor(page: Page) {
    this.page = page;
    this.form = new ProfileForm(page);
  }

  getKioskTab(): Locator {
    return this.page.getByRole("tab", { name: "Kiosk" });
  }

  kioskModeDropdown(): Locator {
    return this.page
      .locator(".ant-select-selector")
      .filter({ hasText: "Restricted Play Store" });
  }

  async selectMultiApplicationKiosk(): Promise<void> {
    await this.page.getByRole("tab", { name: "Applications" }).click();

    await this.kioskModeDropdown().click();
    const multiAppOption = this.page
      .getByText("Multi-Application Kiosk")
      .last();

    await multiAppOption.click();
    await this.page.getByRole("button", { name: "Yes" }).click();
  }

  getTracksButton(): Locator {
    return this.page.getByRole("button", { name: "Tracks" });
  }

  getBottomBannerColorTextbox(): Locator {
    return this.page
      .getByRole("listitem")
      .filter({ hasText: "Bottom Banner Color" })
      .getByRole("textbox");
  }

  getBottomBannerSwitch(): Locator {
    return this.page
      .getByRole("listitem")
      .filter({ hasText: "Show Bottom Banner" })
      .getByRole("switch");
  }

  getBottomBannerTextInput(): Locator {
    return this.page.locator("#string-bottom-banner-text");
  }

  getIncreaseValueButton(): Locator {
    return this.page.getByRole("button", { name: "Increase Value" }).first();
  }

  /** Grid Size "Row" box; the first Increase Value button raises it. */
  getGridRowInput(): Locator {
    return this.page
      .getByRole("listitem")
      .filter({ hasText: "Grid Size" })
      .getByRole("spinbutton")
      .first();
  }

  getSaveButton(): Locator {
    return this.page.getByRole("button", { name: "Save" });
  }

  async navigateToKioskTab(): Promise<void> {
    await this.getKioskTab().click();
  }

  async clickTracksButton(): Promise<void> {
    await this.getTracksButton().click();
  }

  async selectTrack(trackName: string): Promise<void> {
    const radio = this.page.getByRole("radio", { name: trackName });
    await radio.check();
  }

  async clickOK(): Promise<void> {
    await this.page.getByRole("button", { name: "OK" }).click();
  }

  /** Clicks Save, then waits for the profile update and the profile reload after it. */
  async saveChanges(): Promise<void> {
    await this.form.save(this.getSaveButton());
  }

  async configureDisplay(config: {
    increaseValue?: boolean;
    bottomBanner?: boolean;
    bannerText?: string;
    bannerColor?: string;
  }): Promise<void> {
    if (config.increaseValue) {
      await this.getIncreaseValueButton().click();
      // The Row box keeps focus, and the next click on the page only blurs it.
      await this.getGridRowInput().blur();
    }

    if (config.bottomBanner !== undefined) {
      const bannerSwitch = this.getBottomBannerSwitch();
      if ((await bannerSwitch.getAttribute("aria-checked")) !== String(config.bottomBanner)) {
        await bannerSwitch.click();
      }
      await expect(bannerSwitch).toHaveAttribute("aria-checked", String(config.bottomBanner));
    }

    if (config.bannerText) {
      await this.getBottomBannerTextInput().fill(config.bannerText);
    }

    if (config.bannerColor) {
      const colorTextbox = this.getBottomBannerColorTextbox();
      await colorTextbox.click();
      await colorTextbox.fill(config.bannerColor);
      await colorTextbox.press("Escape");
    }

    await this.saveChanges();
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

  async cycleTracks(trackOptions: string[]): Promise<string> {
    await this.clickTracksButton();

    let currentTrack: string | undefined = undefined;
    for (const track of trackOptions) {
      const locator = this.page.getByRole("radio", { name: track });

      if (await locator.isChecked()) {
        currentTrack = track;
        console.log(`Detected current track: "${track}"`);
        break;
      }
    }

    if (!currentTrack) {
      throw new Error(
        `Could not detect any of the tracks: ${trackOptions.join(", ")}`
      );
    }

    const currentIndex = trackOptions.indexOf(currentTrack);
    const nextTrack = trackOptions[(currentIndex + 1) % trackOptions.length];

    await this.selectTrack(nextTrack);
    console.log(`Cycling from "${currentTrack}" to "${nextTrack}"`);

    await this.clickOK();
    await this.saveChanges();

    return nextTrack;
  }

  async cycleNavigationButtons(modes: string[]): Promise<string> {
    return await this.cycleDropdownSetting("Navigation buttons", modes);
  }

  async cyclePowerButton(modes: string[]): Promise<string> {
    return await this.cycleDropdownSetting("Power button", modes);
  }

  async cycleDisplayError(modes: string[]): Promise<string> {
    return await this.cycleDropdownSetting("Display Error Messages", modes);
  }

  async cycleStatusBarInfo(modes: string[]): Promise<string> {
    return await this.cycleDropdownSetting(
      "Status bar information to display",
      modes
    );
  }

  private async cycleDropdownSetting(
    rowText: string,
    modes: string[]
  ): Promise<string> {
    const settingRow = this.page
      .locator("li.ant-list-item")
      .filter({ hasText: rowText });

    const currentValueElement = settingRow.locator(
      ".ant-select-selection-item"
    );
    await currentValueElement.waitFor({ state: "visible" });

    const currentText = (await currentValueElement.textContent())?.trim() ?? "";
    const currentMode = currentText.replace(/\s*\(deprecated\)$/i, "").trim();

    const currentIndex = modes.indexOf(currentMode);
    if (currentIndex === -1) {
      throw new Error(
        `Current mode "${currentMode}" not found in modes: ${modes.join(", ")}`
      );
    }

    const nextMode = modes[(currentIndex + 1) % modes.length];
    console.log(`Cycling "${rowText}" from "${currentMode}" to "${nextMode}"`);

    const shownMode = async () =>
      ((await currentValueElement.textContent()) ?? "")
        .replace(/\s*\(deprecated\)$/i, "")
        .trim();

    // Picked again if the profile reload resets the dropdown before the save
    await this.form.applyAndSave(async () => {
      if ((await shownMode()) !== nextMode) {
        await currentValueElement.click();
        const dropdown = this.page.locator(".ant-select-dropdown:visible");
        await dropdown.waitFor({ state: "visible" });
        await dropdown
          .locator(`.ant-select-item-option[title="${nextMode}"]`)
          .click();
      }
      await expect.poll(shownMode).toBe(nextMode);
    }, this.getSaveButton());

    return nextMode;
  }

  async performMultipleCycles<T extends string>(
    cycleMethod: () => Promise<T>,
    count: number
  ): Promise<T[]> {
    const results: T[] = [];
    for (let i = 0; i < count; i++) {
      const result = await cycleMethod();
      results.push(result);
    }
    return results;
  }
}
