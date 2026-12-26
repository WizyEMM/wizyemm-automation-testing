import { Page, expect, Locator, Request, Response } from "@playwright/test";
import { SideMenu } from "../../../components/sideMenu.component";

export class ProfileManagementPage {
  readonly page: Page;

  private readonly sideMenu: SideMenu;
  private readonly createButton: Locator;
  private readonly saveButton: Locator;
  private readonly okButton: Locator;
  private readonly removeButton: Locator;
  private readonly renameButton: Locator;
  private readonly duplicateButton: Locator;
  private readonly leaveButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.createButton = page.getByRole("button", { name: "plus Create" });
    this.saveButton = page.getByRole("button", { name: "Save" });
    this.okButton = page.getByRole("button", { name: "OK" });
    this.removeButton = page.getByRole("button", { name: "Remove" });
    this.renameButton = page.getByRole("button", { name: "Rename" });
    this.duplicateButton = page.getByRole("button", { name: "Duplicate" });
    this.leaveButton = page.getByRole("button", { name: "Leave" });
    this.sideMenu = new SideMenu(page);
  }

  // True for /profiles list only, not /profiles/:id/...
  private isOnProfileListPage(): boolean {
    const path = new URL(this.page.url()).pathname.replace(/\/$/, "") || "/";
    return path === "/profiles";
  }

  async navigateToProfileManagement(): Promise<void> {
    if (await this.leaveButton.isVisible()) {
      await this.leaveButton.click();
    }
    // Already on list: re-click nav often does not refetch — skip waitForResponse (avoids timeout).
    if (this.isOnProfileListPage()) {
      await this.waitForTable();
      return;
    }

    // First visit from elsewhere. The table shows cached rows before the app's
    // requests finish, and clicking Create in that gap breaks the New Profile
    // dialog (OK never sends the create). So wait for the API requests this
    // navigation actually sent; after "Leave" the app may send none at all.
    const apiRequests: Promise<unknown>[] = [];
    const trackApiRequest = (request: Request) => {
      if (request.method() === "GET" && request.url().includes("/api/")) {
        apiRequests.push(request.response().catch(() => null));
      }
    };
    this.page.on("request", trackApiRequest);
    try {
      // Retries if the side menu re-renders; confirms "Leave" for unsaved changes.
      await this.sideMenu.open({ link: "Profile Management", path: "/profiles" });
      await expect(this.createButton).toBeVisible();
      await this.waitForTable();
    } finally {
      this.page.off("request", trackApiRequest);
    }
    await Promise.all(apiRequests);
  }

  async waitForTable(): Promise<void> {
    await this.page.locator("table").waitFor({ state: "visible" });
    await this.page
      .locator('img[alt="loading"]')
      .waitFor({ state: "hidden" })
      .catch(() => {});
  }

  /**
   * Filters the table by name and returns how many profiles the API matched.
   * Waits for the row only when the API says the profile exists.
   */
  async searchProfile(profileName: string): Promise<number> {
    const searchBox = this.page
      .getByRole("textbox", { name: /Filter by.*name/i })
      .first();
    const filtered = this.page.waitForResponse(
      (resp) =>
        resp.request().method() === "GET" &&
        resp.url().includes("/api/v1/profiles?") &&
        decodeURIComponent(resp.url()).includes(
          `filter[name][LIKE]=%${profileName}%`
        ) &&
        resp.ok()
    );
    await searchBox.clear();
    await searchBox.click();
    await searchBox.fill(profileName);
    await this.page.getByRole("button", { name: "Refresh" }).click();

    const body = await (await filtered).json();
    const matches: number =
      body?.meta?.filteredCount ??
      (Array.isArray(body?.data) ? body.data.length : 0);

    await this.waitForTable();
    if (matches > 0) {
      await expect(
        this.page.locator("table tbody", { hasText: profileName })
      ).toBeVisible();
    }
    return matches;
  }

  async clickSortColumn(columnName: string, reps: number = 3): Promise<void> {
    const locator = this.page
      .locator("#app")
      .getByText(columnName, { exact: true });
    for (let i = 0; i < reps; i++) {
      await this.page
        .locator(".ant-spin-spinning")
        .waitFor({ state: "detached" })
        .catch(() => {});

      // Sort may be client-side only — no reliable list GET per click
      await locator.click();
      await this.waitForTable();
    }
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  async selectFilterOptions(
    filterName: string,
    options: string[],
    clearFirst: boolean = true
  ): Promise<void> {
    const filterButton = this.page
      .locator("th")
      .filter({ hasText: new RegExp(`^${this.escapeRegex(filterName)}\\s`) })
      .getByRole("button", { name: "filter" });
    await filterButton.click();

    if (clearFirst) {
      const clearButton = this.page.getByRole("button", { name: "Clear" });
      if (await clearButton.isVisible()) {
        await clearButton.click();
      }
    }

    for (const option of options) {
      await this.page.getByRole("menuitem", { name: option }).click();
    }

    // Filter OK refetches list — capture GET + click in parallel
    const [filterListResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      this.page.getByRole("button", { name: "OK" }).click(),
    ]);
    expect(filterListResponse.status()).toBe(200);
    await this.waitForTable();
  }
  async countProfilesWithName(profileName: string): Promise<number> {
    if ((await this.searchProfile(profileName)) === 0) return 0;
    const rows = this.page.getByRole("row", {
      name: new RegExp(profileName, "i"),
    });
    return await rows.count();
  }

  async selectProfileByIndex(
    profileName: string,
    index: number = 0
  ): Promise<void> {
    const rows = this.page.getByRole("row", {
      name: new RegExp(profileName, "i"),
    });
    const count = await rows.count();

    if (count === 0) {
      throw new Error(`No profiles found with name: ${profileName}`);
    }
    if (index >= count) {
      throw new Error(
        `Index ${index} out of bounds. Found ${count} profile(s)`
      );
    }

    
    const targetRow = rows.nth(index);
    const profileCheckbox = targetRow.locator('input[type="checkbox"]');
    await profileCheckbox.waitFor({ state: "visible" });
    await profileCheckbox.click();
    await expect(profileCheckbox).toBeChecked();
  }

  async selectAllProfilesWithName(profileName: string): Promise<number> {
    await this.searchProfile(profileName);
    const rows = this.page.getByRole("row", {
      name: new RegExp(profileName, "i"),
    });
    const count = await rows.count();

    for (let i = 0; i < count; i++) {
      const checkbox = rows.nth(i).locator('input[type="checkbox"]');
      await checkbox.waitFor({ state: "visible" });
      if (!(await checkbox.isChecked())) {
        await checkbox.click();
        await expect(checkbox).toBeChecked();
      }
    }
    return count;
  }

  async createProfile(profileName: string, profileType: string): Promise<void> {
    await this.navigateToProfileManagement();
    
    await this.createButton.click();

    const dialog = this.page.getByRole("dialog", { name: "New Profile" });
    const nameInput = dialog.getByRole("textbox", { name: /\* Name/i });
    await nameInput.fill(profileName);
    await expect(nameInput).toHaveValue(profileName);
    await dialog.getByText(profileType).click();

    // Wait for the create POST whatever its status, so a failed create fails right away
    // with the real status instead of timing out.
    const createResponsePromise = this.page.waitForResponse(
      (resp) =>
        new URL(resp.url()).pathname.endsWith("/api/v1/profiles") &&
        resp.request().method() === "POST"
    );
    await dialog.getByRole("button", { name: "OK" }).click();
    const createResponse = await createResponsePromise;

    expect(
      createResponse.status(),
      `Create "${profileName}" failed: ${await createResponse.text().catch(() => "")}`
    ).toBe(201);
    await expect(this.page.getByText("A new profile has been created")).toBeVisible();
  }

  async renameProfile(
    originalProfileName: string,
    newName: string
  ): Promise<void> {
    await this.navigateToProfileManagement();
    await this.searchProfile(originalProfileName);
    await this.selectProfileByIndex(originalProfileName, 0);

    await this.renameButton.click();

    const nameInput = this.page.getByRole("textbox", { name: "* Name :" });
    await nameInput.fill(newName);
    await expect(nameInput).toHaveValue(newName);

    const renameResponsePromise = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles") &&
        resp.status() === 200 &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT")
    );

    const [renameResponse] = await Promise.all([
      renameResponsePromise,
      this.okButton.click(),
    ]);

    expect(renameResponse.status()).toBe(200);

    await expect(this.page.getByText("has been renamed")).toBeVisible();

    await this.page.locator(".ant-modal-wrap").waitFor({ state: "hidden" });

    const searchBox = this.page
      .getByRole("textbox", { name: /Filter by.*name/i })
      .first();
    await searchBox.clear();

    // Validate list GET after Refresh
    const [refreshResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      this.page.getByRole("button", { name: "Refresh" }).click(),
    ]);
    expect(refreshResponse.status()).toBe(200);
    await this.waitForTable();
  }

  async duplicateProfile(originalProfileName: string): Promise<string> {
    await this.navigateToProfileManagement();
    await this.searchProfile(originalProfileName);
    await this.selectProfileByIndex(originalProfileName, 0);

    // Wait for duplicate button to be visible and enabled
    await this.duplicateButton.waitFor({ state: "visible" });
    await this.page.waitForTimeout(500); // Small delay to ensure button is fully ready
    await this.duplicateButton.click({ force: true });
    
    // Wait for OK button in duplicate dialog
    await this.okButton.waitFor({ state: "visible", timeout: 5000 });
    await this.page.waitForTimeout(800); // Wait for dialog to fully render
    
    // Make sure button is enabled before clicking
    await this.okButton.isEnabled().then(async (enabled) => {
      if (!enabled) {
        await this.page.waitForTimeout(500);
      }
    });
    
    // Capture API response and click button in parallel
    const apiResponsePromise = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles") &&
        resp.status() === 201 &&
        resp.request().method() === "POST"
    );
    
    const [apiResponse] = await Promise.all([
      apiResponsePromise,
      this.okButton.click({ force: true }),
    ]);
    
    // Validate API response
    expect(apiResponse.status()).toBe(201);
    console.log(`✓ Duplicate successful - API response: ${apiResponse.status()}`);

    // Extract the duplicated profile name from the API response
    let duplicatedName = `${originalProfileName} - duplicate`;
    try {
      const responseBody = await apiResponse.json();
      if (responseBody.name) {
        duplicatedName = responseBody.name;
      }
    } catch (error) {
      // Silently use default name if API response cannot be parsed
    }

    await this.waitForTable();
    return duplicatedName;
  }

  async deleteProfile(profileName: string): Promise<boolean> {
    await this.navigateToProfileManagement();
    
    // Use searchProfile to ensure proper waiting for profile to appear
    await this.searchProfile(profileName);
    
    // Step 2: Check the checkbox in the row
    const profileRow = this.page.getByRole("row", { name: new RegExp(profileName, "i") }).first();
    const checkbox = profileRow.getByLabel("", { exact: true });
    await checkbox.waitFor({ state: "visible" });
    await checkbox.check();
    await expect(checkbox).toBeChecked();
    
    // Step 3: Click Remove button
    await this.removeButton.click();
    
    const deleteResponsePromise = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/v1/profiles/") &&
        resp.request().method() === "DELETE",
      { timeout: 5_000 }
    );

    await this.okButton.click();

    let deleteResponse: Response | null = null;
    try {
      deleteResponse = await deleteResponsePromise;
    } catch {
      deleteResponse = null;
    }

    await this.page.locator("body").click();

    const successMessage = this.page.locator("div").filter({ hasText: "Action Summary Success: 1" });
    const inUseMessage = this.page.locator("div").filter({ hasText: "Profile is used" });

    try {
      await Promise.race([
        successMessage.nth(3).waitFor({ state: "visible" }),
        inUseMessage.waitFor({ state: "visible" }),
      ]);

      const isSuccess = await successMessage.nth(3).isVisible().catch(() => false);
      if (isSuccess) {
        expect(
          deleteResponse,
          "DELETE must complete when the UI reports a successful removal"
        ).not.toBeNull();
        expect([200, 204]).toContain(deleteResponse!.status());
        await successMessage.nth(3).click();
        return true;
      }

      const isInUse = await inUseMessage.isVisible().catch(() => false);
      if (isInUse) {
        expect(
          deleteResponse,
          "DELETE must return when the UI reports profile in use"
        ).not.toBeNull();
        expect(deleteResponse!.status()).toBeGreaterThanOrEqual(400);
        return false;
      }
    } catch {
      return false;
    }

    return false;
  }

  async deleteAllProfilesWithName(profileName: string): Promise<number> {
    let deletedCount = 0;
    let attempts = 0;
    const maxAttempts = 5;

    while (attempts < maxAttempts) {
      await this.navigateToProfileManagement();
      const count = await this.countProfilesWithName(profileName);
      
      if (count === 0) {
        break;
      }

      const success = await this.deleteProfile(profileName);
      if (success) {
        deletedCount++;
      } else {
        break;
      }

      attempts++;
    }

    return deletedCount;
  }

  async openProfile(profileName: string): Promise<void> {
    const row = this.page.getByRole("row", { name: profileName }).first();
    // Capture profile detail GET + link click in parallel
    const [detailResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles/") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      row.locator("a").first().click(),
    ]);
    // Validate API response
    expect(detailResponse.status()).toBe(200);
    await expect(this.page).toHaveURL(
      /\/profiles\/[a-zA-Z0-9-]+\/(policies|personal-policies)/
    );
  }

  // Open profile by row has-text (metadata tests) — same GET assert as openProfile
  async openProfileDetailsFromTable(profileName: string): Promise<void> {
    const firstProfileLink = this.page
      .locator(`tr:has-text("${profileName}") a`)
      .first();
    // Capture profile detail GET + link click in parallel
    const [detailResponse] = await Promise.all([
      this.page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles/") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      ),
      firstProfileLink.click(),
    ]);
    // Validate API response
    expect(detailResponse.status()).toBe(200);
    await expect(this.page).toHaveURL(
      /\/profiles\/[a-zA-Z0-9-]+\/(policies|personal-policies)/
    );
  }

  async verifyProfilePage(profileName: string): Promise<void> {
    await expect(this.page.getByRole("heading")).toContainText(profileName);
  }

  async verifyLastUpdateFields(): Promise<void> {
    await expect(this.page.getByText("Last Update Time")).toBeVisible();
    // A freshly created profile can open before its update info is available,
    // so reload until "Last Updated By" shows
    const updatedBy = this.page.getByText("Last Updated By");
    await expect(async () => {
      if (!(await updatedBy.isVisible())) {
        await this.page.reload();
      }
      await expect(updatedBy).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
  }

  async profileExists(profileName: string): Promise<boolean> {
    return (await this.countProfilesWithName(profileName)) > 0;
  }

  private generateTimestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  async ensureCleanProfile(profileName: string): Promise<void> {
    await this.navigateToProfileManagement();
    const count = await this.countProfilesWithName(profileName);

    if (count > 0) {
      console.log(
        `Found ${count} existing profile(s) with name: ${profileName}. Cleaning up...`
      );
      await this.deleteAllProfilesWithName(profileName);
      await this.navigateToProfileManagement();
    } else {
      console.log(`No existing profiles found with name: ${profileName}`);
    }
  }
}
