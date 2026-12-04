import { Page, expect } from "@playwright/test";

/**
 * Opens a page under a side menu group, e.g. "Fleet Tracking" > "Geofencing".
 *
 * The side menu re-renders shortly after load (extra items arrive) and only one
 * group stays open at a time, so a group can collapse right before the link is
 * clicked ("element was detached"). Retry open + click until the URL shows we
 * actually landed on the page.
 *
 * @param menuName  side menu group, e.g. "Application Management"
 * @param linkName  link inside the group, e.g. "System Applications"
 * @param path      URL path of the page, e.g. "/apps/system"
 */
export async function openSideMenuPage(
  page: Page,
  menuName: string,
  linkName: string,
  path: string
): Promise<void> {
  const sideMenu = page.locator("ul.ant-menu-root");
  const group = sideMenu.getByRole("menuitem", { name: menuName, exact: true });
  const link = sideMenu.getByRole("link", { name: linkName, exact: true });

  await expect(group).toBeVisible({ timeout: 60_000 });
  await expect(async () => {
    if ((await group.getAttribute("aria-expanded")) !== "true") {
      await group.click({ timeout: 5_000 });
    }
    await link.click({ timeout: 2_000 });
    await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`), { timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
}
