import { test, expect } from "../../fixtures/jamfTest";
import config from "../../../utils/env";
import { ApplicationManagementPage } from "../../pages/application/applicationmanagement.page";
import { applicationManagementData } from "../../data/application/applicationmanagementdata";
import { generateAppPackageName } from "../../pages/application/application.helpers";

const { managedApp, publicApp, webApp, systemApp } = applicationManagementData;

test.describe.configure({ timeout: 60_000 });

test.beforeEach(async ({ page }) => {
    // Navigate to dashboard to trigger auth from storageState
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);
    
    const appMgmtPage = new ApplicationManagementPage(page);
    await appMgmtPage.navigateToApplicationManagement();
});

test('addManagedApp - add a sideloaded app to the List of Applications', {tag: [`@smoke`,`@regression`]}, async ({ page }) => {
    const appMgmtPage = new ApplicationManagementPage(page);
    const appPackageName = generateAppPackageName();

    await appMgmtPage.navigateToManagedApplications();
    await appMgmtPage.addManagedApplication(managedApp.name, appPackageName);
    await appMgmtPage.removeManagedApplication(managedApp.rowName);
});

test('publicApps - search and click on public application', {tag: [`@smoke`,`@regression`]}, async ({ page }) => {
    const appMgmtPage = new ApplicationManagementPage(page);

    await appMgmtPage.navigateToPublicApplications();
    await appMgmtPage.searchPublicApp(publicApp.searchTerm);
    await appMgmtPage.clickPublicApp(publicApp.appName);
    await appMgmtPage.verifyPublicAppText(publicApp.expectedText);
});

test('webApps - add, verify, and delete new web app in Google play store', {tag: [`@smoke`,`@regression`]}, async ({ page }) => {
    const appMgmtPage = new ApplicationManagementPage(page);

    await appMgmtPage.navigateToWebApplications();
    const webAppName = `WebApp-${Math.random().toString(36).substring(2, 7)}`;
    await appMgmtPage.createWebApp(webAppName, webApp.url);
    await appMgmtPage.verifyWebAppText(webApp.expectedText);
    await appMgmtPage.deleteWebApp(webAppName);
    await appMgmtPage.verifyWebAppDeleted(webApp.title);
});

test('systemApps - sort system apps by name, package name, brand, and model', {tag: [`@smoke`,`@regression`]}, async ({ page }) => {
    const appMgmtPage = new ApplicationManagementPage(page);

    await appMgmtPage.navigateToSystemApplications();
    
    await appMgmtPage.sortSystemAppsColumn(systemApp.sortColumns.name);
    await appMgmtPage.sortSystemAppsColumn(systemApp.sortColumns.packageName);
    await appMgmtPage.sortSystemAppsColumn(systemApp.sortColumns.brand);
    await appMgmtPage.sortSystemAppsColumn(systemApp.sortColumns.model);
    
    await appMgmtPage.selectDevice();
});