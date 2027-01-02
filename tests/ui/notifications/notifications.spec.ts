import { test, expect } from "../../fixtures/jamfTest";
import config from "../../../utils/env";
import { NotificationsPage } from "../../pages/notifications/notifications.page";
import { notificationTestData } from "../../data/notifications/notificationsdata";

test.describe.configure({ timeout: 60_000 });

test.describe("Notification Settings", () => {
  let notificationsPage: NotificationsPage;

  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard to trigger auth from storageState
    await page.goto(`${config.baseUrl}/dashboard`);
    await expect(page).toHaveURL(/dashboard/);

    notificationsPage = new NotificationsPage(page);
  });

  test("notifEmailSettings - should configure notification settings and verify email frequency options", { tag: [`@smoke`, `@regression`] }, async () => {
    await notificationsPage.openConfiguration();

    await notificationsPage.toggleBellNotifications();
    await notificationsPage.toggleEmailNotifications();

    await notificationsPage.updateSettings();

    await notificationsPage.ensureEmailNotificationsEnabled();
    expect(await notificationsPage.isEmailFrequencySelectorEnabled()).toBe(
      true
    );

    await notificationsPage.openEmailFrequencyDropdown();
    const visibleOptions = await notificationsPage.getVisibleFrequencyOptions();
    for (const expectedOption of notificationTestData.emailFrequencyOptions) {
      expect(
        visibleOptions.some((option) =>
          option.toLowerCase().includes(expectedOption.toLowerCase())
        )
      ).toBe(true);
    }
  });
});
