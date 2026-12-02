import { test, expect } from "../../_base/jamfTest";
import config from "../../../utils/env";
import { ProfileManagementPage } from "../shared/profilemanagement.page";
import { generateUniqueProfileName, AutomationProfiles, ManagedProfiles } from "../shared/profiledata";
import {
  getCreatedProfile,
  setCreatedProfile,
  getModifiedProfile,
  setModifiedProfile,
  hasCreatedProfile,
  hasModifiedProfile,
  clearAllProfiles,
} from "../shared/profileDataStore";

type CreatedType = "fm" | "cope" | "byod";

test.describe("Profile Management", () => {
  let profileMgmt: ProfileManagementPage;
  let unlinkedProfileName: string | undefined;

  /** Every profile this suite may create: the fixed names plus the duplicate (its name comes from the app). */
  const suiteProfileNames = (): string[] => {
    const names: string[] = [
      ManagedProfiles.fm.name,
      ManagedProfiles.cope.name,
      ManagedProfiles.byod.name,
      ManagedProfiles.renamedFm,
    ];
    if (hasModifiedProfile("duplicatedCope")) names.push(getModifiedProfile("duplicatedCope"));
    return names;
  };

  /** Deletes any leftover with the fixed name, creates the profile, checks it's in the table, then stores it. */
  const createManagedProfile = async (type: CreatedType): Promise<void> => {
    const { name, type: profileType } = ManagedProfiles[type];

    await profileMgmt.ensureCleanProfile(name);
    await profileMgmt.createProfile(name, profileType);
    await profileMgmt.navigateToProfileManagement();
    expect(await profileMgmt.profileExists(name), `"${name}" should be in the table`).toBe(true);

    setCreatedProfile(type, name);
  };

  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard to trigger auth from storageState
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);
    profileMgmt = new ProfileManagementPage(page);
    await profileMgmt.navigateToProfileManagement();
  });

  // deleteUnlinkedProfile: remove its profile even if the delete step failed.
  test.afterEach(async () => {
    if (!unlinkedProfileName) return;
    const name = unlinkedProfileName;
    unlinkedProfileName = undefined;
    await profileMgmt.navigateToProfileManagement();
    await profileMgmt.deleteAllProfilesWithName(name);
  });

  test("filterAndSearch - Test sorting and filtering", async ({ page }) => {
    const profilePage = new ProfileManagementPage(page);

    await profilePage.navigateToProfileManagement();

    await profilePage.clickSortColumn("Name");
    await profilePage.clickSortColumn("Mode");
    await profilePage.clickSortColumn("Last Update Time");

    await profilePage.selectFilterOptions(
      "Mode",
      [
        "Fully managed",
        "Company-owned with work profile",
        "Personally owned with work profile",
      ],
      true
    );

    await profilePage.selectFilterOptions(
      "Geolocation",
      ["Enabled", "Disabled"],
      true
    );

    await profilePage.selectFilterOptions(
      "Play Store Mode",
      ["Restricted", "Open"],
      true
    );

    await profilePage.selectFilterOptions(
      "Kiosk",
      ["Enabled", "Disabled"],
      true
    );
  });

  test("searchProfile - Search for Automation profiles", async ({ page }) => {
    const profilePage = new ProfileManagementPage(page);
    const searchProfiles = [
      AutomationProfiles.byod,
      AutomationProfiles.cowp,
      AutomationProfiles.fm,
    ];

    await profilePage.navigateToProfileManagement();

    // Test search for each profile individually
    for (const profileName of searchProfiles) {
      // Set up network request listener BEFORE taking action
      const responsePromise = page.waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/profiles") &&
          resp.request().method() === "GET" &&
          resp.status() === 200
      );

      // Fill search box
      const searchBox = page
        .getByRole("textbox", { name: /Filter by.*name/i })
        .first();
      await searchBox.clear();
      await searchBox.fill(profileName);

      // Click Refresh button to apply filter
      const [searchRefreshResponse] = await Promise.all([
        responsePromise,
        page.getByRole("button", { name: "Refresh" }).click({ force: true }),
      ]);
      // Validate API response
      expect(searchRefreshResponse.status()).toBe(200);

      // Wait for the profile name to appear in the table body
      const profileRow = page.locator(`table tbody`, { hasText: profileName });
      await profileRow.waitFor({ state: "visible", timeout: 5000 });

      const profileText = page.getByText(profileName, { exact: true });
      const count = await profileText.count();
      expect(count).toBeGreaterThan(0);
    }
  });

  // Create → modify → delete share profiles through the data store and run in file order.
  // Profiles have fixed names: each create first deletes any leftover with that name.

  test("createFM - Fully Managed Profile", async () => {
    await createManagedProfile("fm");
  });

  test("createCOPE - Company-Owned Profile", async () => {
    await createManagedProfile("cope");
  });

  test("createBYOD - Personally-Owned Profile", async () => {
    await createManagedProfile("byod");
  });

  test("renameProfile - Rename FM profile", async () => {
    test.skip(!hasCreatedProfile("fm"), "Needs the profile from createFM");
    const renamedName = ManagedProfiles.renamedFm;

    await profileMgmt.ensureCleanProfile(renamedName);
    await profileMgmt.renameProfile(getCreatedProfile("fm"), renamedName);
    setModifiedProfile("renamedFm", renamedName);

    expect(await profileMgmt.profileExists(renamedName)).toBe(true);
  });

  test("verifyRenamedProfile - Confirm FM was renamed with metadata", async () => {
    test.skip(!hasModifiedProfile("renamedFm"), "Needs the profile from renameProfile");
    const renamedName = getModifiedProfile("renamedFm");

    expect(await profileMgmt.profileExists(renamedName)).toBe(true);
    await profileMgmt.openProfileDetailsFromTable(renamedName);
    await profileMgmt.verifyLastUpdateFields();
  });

  test("duplicateProfile - Duplicate COPE profile", async () => {
    test.skip(!hasCreatedProfile("cope"), "Needs the profile from createCOPE");

    const duplicatedName = await profileMgmt.duplicateProfile(getCreatedProfile("cope"));
    setModifiedProfile("duplicatedCope", duplicatedName);

    expect(await profileMgmt.countProfilesWithName(duplicatedName)).toBeGreaterThanOrEqual(1);
  });

  test("verifyDuplicatedProfile - Confirm COPE duplication with metadata", async () => {
    test.skip(!hasModifiedProfile("duplicatedCope"), "Needs the profile from duplicateProfile");
    const duplicatedName = getModifiedProfile("duplicatedCope");

    expect(await profileMgmt.countProfilesWithName(duplicatedName)).toBeGreaterThanOrEqual(1);
    await profileMgmt.openProfileDetailsFromTable(duplicatedName);
    await profileMgmt.verifyLastUpdateFields();
  });

  test("deleteLinkedProfile - Should Fail", async () => {
    const linkedProfileName = "Playwright Linked";
    test.skip(!(await profileMgmt.profileExists(linkedProfileName)), `"${linkedProfileName}" is missing`);

    expect(await profileMgmt.deleteProfile(linkedProfileName)).toBe(false);
  });

  test("deleteUnlinkedProfile - Should Succeed", async () => {
    unlinkedProfileName = generateUniqueProfileName("Delete-Unlinked");

    await profileMgmt.createProfile(unlinkedProfileName, ManagedProfiles.fm.type);
    expect(await profileMgmt.deleteProfile(unlinkedProfileName)).toBe(true);
  });

  test("cleanupCreatedProfiles - Delete all profiles from Create suite", async () => {
    test.setTimeout(120_000); // searches every suite profile name, ~50 s
    for (const name of suiteProfileNames()) {
      await profileMgmt.deleteAllProfilesWithName(name);
    }
    clearAllProfiles();
  });

  test("verifyCleanup - Confirm all test profiles are deleted", {tag: [`@smoke`, `@regression`]}, async () => {
    test.setTimeout(120_000); // searches every suite profile name, ~50 s
    for (const name of suiteProfileNames()) {
      expect(await profileMgmt.profileExists(name), `"${name}" should be deleted`).toBe(false);
    }
  });
});
