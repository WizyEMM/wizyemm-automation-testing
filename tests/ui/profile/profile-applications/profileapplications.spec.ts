import { test, expect } from "../../../fixtures/profile.fixture";
import { ApplicationsPage } from "../../../pages/profile/applications.page";
import { PersonalAppsPage } from "../../../pages/profile/personalapplications.page";
import { ProfileData } from "../../../data/profile/profiledata";

test.describe.configure({ timeout: 60_000 });

test.describe("Profile Application Tests", () => {
  let appsPage: ApplicationsPage;
  let personalApps: PersonalAppsPage;

  // The profile fixtures sign in, create the profile and delete it after each test.
  test.beforeEach(async ({ page }) => {
    appsPage = new ApplicationsPage(page);
    personalApps = new PersonalAppsPage(page);
  });

  test("whiteRemove - FM Add and remove application from whitelist", {tag: [`@smoke`, `@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(ProfileData.applications.slack);
    await appsPage.removeApplicationFromWhitelist(
      ProfileData.applications.slack
    );
    await appsPage.saveChanges();
  });

  test("installTypes - FM Cycle through install types", {tag: [`@smoke`,`@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(
      ProfileData.applications.wizyVision
    );

    const appRow = await appsPage.getAppRow(
      ProfileData.applications.appRowWizyVision
    );
    const results: string[] = [];

    for (let i = 0; i < ProfileData.installTypes.length; i++) {
      const newType = await appsPage.cycleInstallType(
        appRow,
        ProfileData.installTypes
      );
      results.push(newType);
    }

    const [a, b, c] = results;
    const expectedTypes = [
      ProfileData.installTypes[
        (ProfileData.installTypes.indexOf(a) + 1) %
          ProfileData.installTypes.length
      ],
      ProfileData.installTypes[
        (ProfileData.installTypes.indexOf(a) + 2) %
          ProfileData.installTypes.length
      ],
      a,
    ];

    expect([b, c, a]).toEqual(expectedTypes);
    await appsPage.saveChanges();
  });

  test("disableApp - FM Toggle app disable state", {tag: [`@smoke`, `@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(
      ProfileData.applications.wizyVision
    );
    await appsPage.toggleAppDisable(ProfileData.applications.appRowWizyVision);
    await appsPage.saveChanges();
  });

  test("playStoreMode - FM Cycle through Play Store modes", {tag: [`@smoke`, `@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();

    const a = await appsPage.cyclePlayStoreMode(
      ProfileData.playStoreModes.work
    );
    const b = await appsPage.cyclePlayStoreMode(
      ProfileData.playStoreModes.work
    );
    const c = await appsPage.cyclePlayStoreMode(
      ProfileData.playStoreModes.work
    );

    const expectedModes = [
      ProfileData.playStoreModes.work[
        (ProfileData.playStoreModes.work.indexOf(a) + 1) %
          ProfileData.playStoreModes.work.length
      ],
      ProfileData.playStoreModes.work[
        (ProfileData.playStoreModes.work.indexOf(a) + 2) %
          ProfileData.playStoreModes.work.length
      ],
      a,
    ];
    
    expect([b, c, a]).toEqual(expectedModes);
    await appsPage.saveChanges();
  });

  test("appConfig - FM Configure app settings", {tag:[`@smoke`, `@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(
      ProfileData.applications.wizyVision
    );
    await appsPage.openAppConfiguration(
      ProfileData.applications.appRowWizyVision
    );
    await appsPage.toggleConfigurationSwitch();
    await appsPage.submitConfiguration();

    const downloadTriggered = await appsPage.exportConfiguration(
      ProfileData.applications.appRowWizyVision
    );
    expect(downloadTriggered).toBe(true);
  });

  test("appPermissions - FM Cycle through permission states", {tag: [`@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(
      ProfileData.applications.wizyVision
    );
    await appsPage.openAppPermissions(
      ProfileData.applications.appRowWizyVision
    );
    await appsPage.cyclePermissionState(
      ProfileData.applications.appRowWizyVision,
      ProfileData.permissions.camera,
      ProfileData.permissionStates
    );
  });

  test("appTrack - FM Cycle through app tracks", {tag:[`@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.addApplicationToWhitelist(
      ProfileData.applications.wizyVision
    );

    await appsPage.openAppTracks(ProfileData.applications.appRowWizyVision);
    const tracks = await appsPage.getAvailableTracks();
    test.skip(
      tracks.length < 2,
      `WizyVision has ${tracks.length} track(s) on this instance; at least 2 are needed to switch`
    );
    const initial = await appsPage.getSelectedTrack(tracks);

    const results: string[] = [];
    for (let i = 0; i < tracks.length; i++) {
      results.push(
        await appsPage.cycleTrack(ProfileData.applications.appRowWizyVision, tracks)
      );
    }

    // Each step moves to the next track; after a full cycle it is back where it started
    const start = tracks.indexOf(initial);
    const expected = results.map((_, i) => tracks[(start + 1 + i) % tracks.length]);
    expect(results).toEqual(expected);
    expect(results[results.length - 1]).toBe(initial);
  });


  test("personalWhiteRemove - FM Single kiosk app management", {tag:[`@smoke`,`@regression`]}, async ({ page, fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();

    // Set Play Store Mode to Restricted then Kiosk
    await appsPage.setPlayStoreMode("Restricted Play Store");
    await appsPage.setPlayStoreMode("Single-Application Kiosk");
    
    // Confirm kiosk mode switch
    await page.getByRole("button", { name: "Yes" }).click();
    await page.waitForTimeout(500);

    // Add application in kiosk mode
    await appsPage.addKioskModeApplication(
      ProfileData.applications.wizyVision
    );

    // Dismiss success message
    await page.waitForTimeout(300);

    // Remove the application
    await appsPage.removeKioskModeApplication(
      ProfileData.applications.wizyVision
    );
  });

  test("personalPlayStoreMode - COPE personal apps", {tag:[`@smoke`, `@regression`]}, async ({ copeProfile }) => {
    await copeProfile.open();
    await personalApps.navigateToPersonalAppsTab();

    const a = await personalApps.cyclePlayStoreMode(
      ProfileData.playStoreModes.personal
    );
    const b = await personalApps.cyclePlayStoreMode(
      ProfileData.playStoreModes.personal
    );

    const expectedModes = [
      ProfileData.playStoreModes.personal[
        (ProfileData.playStoreModes.personal.indexOf(a) + 1) %
          ProfileData.playStoreModes.personal.length
      ],
      a,
    ];

    expect([b, a]).toEqual(expectedModes);
  });

  test("actionsAdvanced - FM Toggle advanced permissions", {tag:[`@smoke`, `@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await appsPage.navigateToApplicationsTab();
    await appsPage.openAdvancedSettings();
    await appsPage.toggleMultipleAdvancedPermissions(
      ProfileData.advancedPermissions
    );
    await appsPage.saveAdvancedSettings();
  });
});
