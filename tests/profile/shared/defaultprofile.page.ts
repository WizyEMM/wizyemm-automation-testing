import { Page, expect, Locator } from "@playwright/test";
import { SettingsPage } from "../../settings/settings.page";
import { globalEnrollmentPage } from "../../enrollment/globalenrollment.page";
import { ProfileManagementPage } from "./profilemanagement.page";

export class DefaultProfilePage {
  readonly page: Page;
  private readonly defaultProfileButton: Locator;
  private readonly defaultProfileModal: Locator;
  private readonly defProfileInfoText: Locator;
  readonly defProfileCodDropdown: Locator;
  readonly defProfileByodDropdown: Locator;
  private readonly defProfileSaveButton: Locator;
  private readonly defProfileCancelButton: Locator;
  private readonly defProfileBanner: Locator;
  private enterpriseType?: string;
  private readonly settingsPage: SettingsPage;
  private readonly upgradedInstance = "MANAGED_GOOGLE_DOMAIN";

  constructor(page: Page) {
    this.page = page;
    this.settingsPage = new SettingsPage(page);
    this.defaultProfileButton = page.getByRole("button", {
      name: "Default Profiles",
      exact: true,
    });
    this.defaultProfileModal = page.getByRole("dialog", {
      name: "Default enrollment profiles",
    });
    this.defProfileInfoText = page
      .getByRole("alert")
      .filter({ hasText: /Specify (the )?default profile/ });
    this.defProfileCodDropdown = page.locator("#default-profile-selector");
    this.defProfileByodDropdown = page.locator("#mgd-default-profile-selector");
    this.defProfileSaveButton = page.getByRole("button", {
      name: "Save default profiles",
    });
    this.defProfileCancelButton = page.getByRole("button", { name: "Cancel" });
    this.defProfileBanner = this.page
      .getByRole("alert")
      .filter({ hasText: "Default enrollment profiles are not set" });

    const settingsPage = new SettingsPage(this.page);
  }

  async clickSaveDefaultProfile(): Promise<void> {
    await this.defProfileSaveButton.click();
  }

  // Retrieve profile names via API
  async getProfilesAPI(): Promise<{
    codProfilesAPI: string[];
    byodProfilesAPI?: string[];
  }> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;
    let byodProfilesAPI: string[] | undefined;

    const [profilesResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles") &&
          resp.url().includes("include=wifi-networks") &&
          resp.request().method() === "GET" &&
          resp.ok(),
      ),
      this.page.reload(),
    ]);
    const body = await profilesResponse.json();
    const isByod = (profile: any) =>
      profile.attributes.managementMode == "PERSONALLY_OWNED_WITH_WORK_PROFILE";

    const codProfilesAPI = body.data
      .filter((profile: any) => !isByod(profile))
      .map((profile: any) => profile.attributes.name);

    if (enterpriseType === this.upgradedInstance) {
      byodProfilesAPI = body.data
        .filter(isByod)
        .map((profile: any) => profile.attributes.name);
    }
    return { codProfilesAPI, byodProfilesAPI };
  }

  // Get initially selected default profiles (COD & BYOD)
  async getInitialProfiles(): Promise<{
    initialCod: string;
    initialByod?: string;
  }> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;
    let initialByod: string | undefined;

    await this.defaultProfileButton.click();
    await this.page.waitForTimeout(1000);

    const initialCod = await this.page
      .locator(".ant-select-selector")
      .filter({ has: this.defProfileCodDropdown })
      .innerText();

    if (enterpriseType === this.upgradedInstance) {
      initialByod = await this.page
        .locator(".ant-select-selector")
        .filter({ has: this.defProfileByodDropdown })
        .innerText();
    }
    await this.defProfileCancelButton.click();
    return { initialCod, initialByod };
  }

  private async restoreProfile(
    dropdown: Locator,
    initialProfile?: string,
    currentProfile?: string,
  ): Promise<void> {
    if (initialProfile === undefined) return;

    if (initialProfile === "Select profile") {
      await this.removeProfile(dropdown, currentProfile);
    } else {
      await dropdown.click({ force: true });
      await this.page
        .getByTitle(initialProfile, { exact: true })
        .last()
        .click();
    }
  }

  // Restores initially selected default profiles (COD & BYOD)
  async restoreInitialProfile(
    codDropdown: Locator,
    byodDropdown: Locator,
    codInitialProfile?: string,
    codCurrentProfile?: string,
    byodInitialProfile?: string,
    byodCurrentProfile?: string,
  ): Promise<void> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;

    await this.defaultProfileButton.click();
    await this.restoreProfile(
      codDropdown,
      codInitialProfile,
      codCurrentProfile,
    );

    if (enterpriseType === this.upgradedInstance) {
      await this.restoreProfile(
        byodDropdown,
        byodInitialProfile,
        byodCurrentProfile,
      );
    }
    if (await this.defProfileSaveButton.isEnabled()) {
      await this.defProfileSaveButton.click();
    } else {
      await this.defProfileCancelButton.click();
    }
  }

  // Checks if dropdowns match the API response
  private async profilesMatch(
    dropdown: Locator,
    profileArray?: string[],
  ): Promise<void> {
    if (!profileArray) return;

    await dropdown.click({ force: true });
    for (const profileName of profileArray) {
      await expect(
        this.page.getByTitle(profileName, { exact: true }).last(),
      ).toBeVisible();
    }
    await this.defaultProfileModal.click();
  }

  async verifyBanner(codProfile: string, byodProfile?: string): Promise<void> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;

    // no empty dropdown => banner is not visible
    await this.selectDefaultProfile(false, codProfile, byodProfile);
    await this.defProfileSaveButton.click();
    await expect(this.defProfileBanner).not.toBeVisible();

    await this.defaultProfileButton.click();
    await this.removeProfile(this.defProfileCodDropdown, codProfile);
    await this.defProfileSaveButton.click();

    if (enterpriseType === this.upgradedInstance) {
      await expect(this.defProfileBanner).toBeVisible();

      await this.defaultProfileButton.click();
      await this.removeProfile(this.defProfileByodDropdown, byodProfile);
      await this.defProfileSaveButton.click();
      await expect(this.defProfileBanner).toBeVisible();
    } else {
      await expect(this.defProfileBanner).not.toBeVisible();
    }
  }

  // Navigates to Default Profiles and verify its elements
  async verifyDefaultProfile(
    initialCod: string,
    codProfilesAPI: string[],
    initialByod?: string,
    byodProfilesAPI?: string[],
  ): Promise<void> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;
    const profilePage = new ProfileManagementPage(this.page);

    await profilePage.waitForTable();
    await this.defaultProfileButton.click();
    await expect(this.defaultProfileModal).toBeVisible();
    await expect(this.defProfileInfoText).toBeVisible();
    await expect(this.defProfileCancelButton).toBeVisible();

    // COD and BYOD dropdowns should match the API response
    await this.profilesMatch(this.defProfileCodDropdown, codProfilesAPI);
    if (enterpriseType === this.upgradedInstance) {
      await this.profilesMatch(this.defProfileByodDropdown, byodProfilesAPI);
    }
    await this.defProfileCancelButton.click();

    // Updates profile dropdown and checks save button state
    const { newCod, newByod } = await this.selectDifferentProfile(
      initialCod,
      codProfilesAPI,
      initialByod,
      byodProfilesAPI,
    );
    const clickSave = false;
    await this.selectDefaultProfile(clickSave, newCod, newByod);
  }

  // Select default profiles
  async selectDefaultProfile(
    clickSave: boolean,
    codProfile: string,
    byodProfile?: string,
  ): Promise<void> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;

    await this.defaultProfileButton.click();

    await this.defProfileCodDropdown.click({ force: true });
    await this.page.getByTitle(codProfile).last().click();

    if (byodProfile && enterpriseType === this.upgradedInstance) {
      await this.defProfileByodDropdown.click({ force: true });
      await this.page.getByTitle(byodProfile).last().click();
    }
    await expect(this.defProfileSaveButton).toBeEnabled();

    if (clickSave) {
      await this.defProfileSaveButton.click();
      await this.verifyAfterSave(codProfile, byodProfile);
    }
  }

  // Essential for updating a dropdown by selecting a different profile
  async selectDifferentProfile(
    initialCod: string,
    codProfilesAPI: string[],
    initialByod?: string,
    byodProfilesAPI?: string[],
  ): Promise<{ newCod: string; newByod?: string }> {
    await this.defaultProfileButton.click();

    // Before updating any profile dropdown
    await expect(this.defProfileSaveButton).toBeDisabled();

    // looks for a different profile to select, else, select the first profile
    const newCod =
      codProfilesAPI.find((profileName) => profileName !== initialCod) ??
      codProfilesAPI[0];
    const newByod =
      byodProfilesAPI?.find((profileName) => profileName !== initialByod) ??
      byodProfilesAPI?.[0];
    await this.defProfileCancelButton.click();

    return { newCod, newByod };
  }

  // Removes a profile
  private async removeProfile(
    dropdown: Locator,
    selectedProfile?: string,
  ): Promise<void> {
    if (selectedProfile === "Select profile") return;

    const selector = this.page.locator(".ant-select").filter({ has: dropdown });
    await selector.hover();

    const clearIcon = selector.locator(".ant-select-clear");
    if ((await clearIcon.count()) === 0) return; // already empty, nothing to clear
    await clearIcon.click();
  }

  // Remove default profiles
  async removeDefaultProfiles(
    selectedCOD: string,
    selectedBYOD?: string,
  ): Promise<void> {
    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;

    await this.defaultProfileButton.click();

    const codEmpty = selectedCOD === "Select profile";
    const byodEmpty =
      selectedBYOD === "Select profile" || selectedBYOD === undefined;

    if (codEmpty && byodEmpty) {
      await this.defProfileCancelButton.click();
      return;
    }

    await this.removeProfile(this.defProfileCodDropdown, selectedCOD);
    if (enterpriseType === this.upgradedInstance) {
      await this.removeProfile(this.defProfileByodDropdown, selectedBYOD);
    }
    await this.defProfileSaveButton.click();

    await this.verifyAfterSave(
      "Select profile",
      enterpriseType === this.upgradedInstance ? "Select profile" : undefined,
    );
  }

  private async verifyAfterSave(
    selectedCod: string,
    selectedByod?: string,
  ): Promise<void> {
    // Success toast
    await expect(
      this.page.getByRole("img", { name: "check-circle" }),
    ).toBeVisible();

    this.enterpriseType ??= await this.settingsPage.getEnterpriseType();
    const enterpriseType = this.enterpriseType;
    const profilePage = new ProfileManagementPage(this.page);

    // Enrollment > Global QR dropdown
    const enrollmentPage = new globalEnrollmentPage(this.page);
    await enrollmentPage.navigateToGlobalQRCode();

    const dropdownCod = this.page
      .locator(".ant-select-selector")
      .filter({ has: this.defProfileCodDropdown });
    await expect(dropdownCod).toHaveText(selectedCod);

    if (
      enterpriseType === this.upgradedInstance &&
      selectedByod !== undefined
    ) {
      const dropdownByod = this.page
        .locator(".ant-select-selector")
        .filter({ has: this.defProfileByodDropdown });
      await expect(dropdownByod).toHaveText(selectedByod);
    }

    await profilePage.navigateToProfileManagement();
  }
}
