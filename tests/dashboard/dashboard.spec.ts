import { test } from "../_base/jamfTest";
import config from "../../utils/env";
import {
  DashboardPage,
  HeaderNavigationPage,
  DashboardCustomizationPage,
  AlertEventsPage,
} from "../dashboard/dashboard.page";


test.describe("Dashboard Navigation", () => {
  test("navigateMenu - should navigate through main menu items and return to dashboard", { tag: [`@smoke`, `@regression`] }, async ({
    page,
  }) => {
    const dashboardPage = new DashboardPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    await dashboardPage.navigateToProfiles();
    await dashboardPage.verifyURL(`${config.baseUrl}/profiles`);
    await dashboardPage.clickLogo();

    await dashboardPage.navigateToUsers();
    await dashboardPage.verifyURL(`${config.baseUrl}/config/users`);
    await dashboardPage.clickLogo();

    await dashboardPage.navigateToRegisteredDevices();
    await dashboardPage.verifyURL(`${config.baseUrl}/devices/manage/list`);
    await dashboardPage.clickLogo();

    await dashboardPage.navigateToEnrolledDevices();
    await dashboardPage.verifyURL(`${config.baseUrl}/devices/manage/list`);
    await dashboardPage.clickLogo();

    await dashboardPage.verifyURL(`${config.baseUrl}/dashboard`);
  });

  test("displayAllWidgets - should display all dashboard widgets", {tag: [`@smoke`, `@regression`]}, async ({ page }) => {
    const dashboardPage = new DashboardPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    await dashboardPage.verifyDashboardWidgets();
  });
});

test.describe("Header Navigation", () => {
  test("openHeaderIcons - should open help center and settings from header icons", { tag: [`@smoke`, `@regression`] }, async ({
    page,
  }) => {
    const dashboardPage = new DashboardPage(page);
    const headerNav = new HeaderNavigationPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    const helpCenterPage1 = await headerNav.waitForPopup(
      async () => await headerNav.clickHelpCenterIcon()
    );
    await headerNav.verifyHelpCenterURL(helpCenterPage1);

    await headerNav.clickSettingsIcon();
    await headerNav.verifyPersonalSettings();

    const helpCenterPage2 = await headerNav.waitForPopup(
      async () => await headerNav.clickHelpCenterLink()
    );
    await headerNav.verifyHelpCenterURL(helpCenterPage2);
  });

  test("openAlertsNotifs - should open alerts and notifications dropdowns", { tag: [`@regression`] }, async ({ page }) => {
    const dashboardPage = new DashboardPage(page);
    const alertPage = new AlertEventsPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    await alertPage.openAlerts();
    await alertPage.openNotifications();
  });

  test("verifyAppVersions - should show valid frontend and backend versions", { tag: [`@smoke`, `@regression`] }, async ({ page }, testInfo) => {
    const dashboardPage = new DashboardPage(page);
    const headerNav = new HeaderNavigationPage(page);

    await dashboardPage.initializeDashboard();
    const frontend = await headerNav.getFrontendVersion();
    const backend = await headerNav.getBackendVersion();
    await headerNav.verifyUserMenuShowsVersion(frontend.version);

    await testInfo.attach("app-versions", {
      body: JSON.stringify({ frontend, backend }, null, 2),
      contentType: "application/json",
    });
    testInfo.annotations.push({
      type: "versions",
      description: `FE v${frontend.version}, BE v${backend.version}`,
    });
  });
});

test.describe("Dashboard Customization", () => {
  test("dragDropWidgets - should drag and drop widgets to reorder dashboard", { tag: [`@smoke`, `@regression`] }, async ({
    page,
  }) => {
    const customizePage = new DashboardCustomizationPage(page);
    const dashboardPage = new DashboardPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    await customizePage.openCustomizeDashboard();
    await customizePage.dragCardToPosition(
      "Last Seen Breakdown",
      "Battery Level Breakdown"
    );
    await customizePage.saveChanges();
    await customizePage.verifySuccessNotification();
    
  });

  // no direct equivalent in Wizy Bin, will categorize as regression
  test("resetDashboard - should reset dashboard to default layout", { tag: [`@smoke`, `@regression`] }, async ({ page }) => {
    const customizePage = new DashboardCustomizationPage(page);
    const dashboardPage = new DashboardPage(page);

    // Auth is handled by globalSetup
    await dashboardPage.initializeDashboard();
    await customizePage.openCustomizeDashboard();
    await customizePage.resetDashboard();

    // Check if reset worked and save button is visible, otherwise cancel
    await customizePage.verifyResetOrCancel();
  });
});
