import { faker } from "@faker-js/faker";
import {
  test as profileTest,
  expect,
  buildTestProfileName,
  PROFILE_TYPES,
} from "../../../fixtures/profile.fixture";
import config from "../../../../utils/env";
import { ProfileManagementPage } from "../../../pages/profile/profilemanagement.page";
import { AutomationProfiles } from "../../../data/profile/profiledata";

/** Own time limit for deleting, so a test that times out still deletes what it made. */
const CLEANUP_FIXTURE_TIMEOUT_MS = 90_000;

/**
 * Each test deletes the profiles it made, pass or fail. Tests call
 * deleteAfterTest(name) before the step that creates a profile under that name.
 */
const test = profileTest.extend<{ deleteAfterTest: (name: string) => void }>({
  deleteAfterTest: [
    async ({ page }, use) => {
      const names: string[] = [];
      await use((name) => names.push(name));

      const profiles = new ProfileManagementPage(page);
      for (const name of names) {
        try {
          await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
          await page.goto(`${config.baseUrl}/dashboard`);
          await profiles.navigateToProfileManagement();
          await profiles.deleteAllProfilesWithName(name);
        } catch (error) {
          console.warn(`Could not delete test profile "${name}":`, error);
        }
      }
    },
    { timeout: CLEANUP_FIXTURE_TIMEOUT_MS },
  ],
});

test.describe("Profile Management", () => {
  let profileMgmt: ProfileManagementPage;

  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard to trigger auth from storageState
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);
    profileMgmt = new ProfileManagementPage(page);
    await profileMgmt.navigateToProfileManagement();
  });

  /** Creates the profile (deleted after the test) and checks it shows in the table. */
  const createAndCheckProfile = async (
    name: string,
    mode: string,
    deleteAfterTest: (name: string) => void
  ): Promise<void> => {
    deleteAfterTest(name);
    await profileMgmt.createProfile(name, mode);
    await profileMgmt.navigateToProfileManagement();
    expect(await profileMgmt.profileExists(name), `"${name}" should be in the table`).toBe(true);
  };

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

      // expect() retries until the table finishes re-rendering; count() would read it only once
      await expect(
        page.locator("table tbody").getByRole("link", { name: profileName, exact: true })
      ).toBeVisible();
    }
  });

  test("createFM - Fully Managed Profile", async ({ deleteAfterTest }, testInfo) => {
    await createAndCheckProfile(buildTestProfileName(testInfo), PROFILE_TYPES.fm, deleteAfterTest);
  });

  test("createCOPE - Company-Owned Profile", async ({ deleteAfterTest }, testInfo) => {
    await createAndCheckProfile(buildTestProfileName(testInfo), PROFILE_TYPES.cope, deleteAfterTest);
  });

  test("createBYOD - Personally-Owned Profile", async ({ deleteAfterTest }, testInfo) => {
    await createAndCheckProfile(buildTestProfileName(testInfo), PROFILE_TYPES.byod, deleteAfterTest);
  });

  test("renameProfile - Rename FM profile", async ({ fmProfile, deleteAfterTest }) => {
    const renamedName = `Auto renamed - ${faker.string.alphanumeric({ length: 5, casing: "lower" })}`;
    deleteAfterTest(renamedName); // fmProfile deletes the original name

    await profileMgmt.renameProfile(fmProfile.name, renamedName);

    expect(await profileMgmt.profileExists(renamedName), `"${renamedName}" should be in the table`).toBe(true);
    await profileMgmt.openProfileDetailsFromTable(renamedName);
    await profileMgmt.verifyLastUpdateFields();
  });

  test("duplicateProfile - Duplicate COPE profile", async ({ copeProfile, deleteAfterTest }) => {
    // The app names the copy after the original, so copeProfile's cleanup would find it
    // too; deleteAfterTest covers a copy name that doesn't contain the original.
    const duplicatedName = await profileMgmt.duplicateProfile(copeProfile.name);
    deleteAfterTest(duplicatedName);

    expect(await profileMgmt.countProfilesWithName(duplicatedName)).toBeGreaterThanOrEqual(1);
    await profileMgmt.openProfileDetailsFromTable(duplicatedName);
    await profileMgmt.verifyLastUpdateFields();
  });

  test("deleteLinkedProfile - Should Fail", async () => {
    const linkedProfileName = "Playwright Linked";
    test.skip(!(await profileMgmt.profileExists(linkedProfileName)), `"${linkedProfileName}" is missing`);

    expect(await profileMgmt.deleteProfile(linkedProfileName)).toBe(false);
  });

  test("deleteUnlinkedProfile - Should Succeed", async ({ deleteAfterTest }, testInfo) => {
    const name = buildTestProfileName(testInfo);
    deleteAfterTest(name); // in case the delete step fails

    await profileMgmt.createProfile(name, PROFILE_TYPES.fm);
    expect(await profileMgmt.deleteProfile(name)).toBe(true);
  });
});
