import { Page, Locator, expect } from "@playwright/test";

/** A side menu destination: a top-level link, or a link inside a group. */
export type SideMenuTarget = {
  /** Group that holds the link, e.g. "Fleet Management". Leave out for top-level links like "Profile Management". */
  group?: string;
  /** Link text, e.g. "Android Device List". */
  link: string;
  /** URL path of the page, e.g. "/devices/manage/list". Used to confirm the page opened. */
  path: string;
};

/**
 * The app's left side menu.
 *
 * The menu first renders without some items. When the account's settings finish
 * loading, items like "VisibilityIQ Dashboard" and "Certificates" are added and the
 * whole menu re-renders, which collapses any open group. A click made in that window
 * is lost: the group closes, or the link is detached before the click lands.
 * open() therefore retries "open group, click link" until the URL shows the page.
 */
export class SideMenu {
  private readonly menu: Locator;
  private readonly leaveButton: Locator;

  constructor(private readonly page: Page) {
    this.menu = page.locator("ul.ant-menu-root");
    // Leaving a page with unsaved changes (e.g. a profile) asks for confirmation.
    this.leaveButton = page.getByRole("button", { name: "Leave" });
  }

  async open({ group, link, path }: SideMenuTarget): Promise<void> {
    const groupItem = group
      ? this.menu.getByRole("menuitem", { name: group, exact: true })
      : undefined;
    const linkItem = this.menu.getByRole("link", { name: link, exact: true });

    await expect(groupItem ?? linkItem).toBeVisible({ timeout: 60_000 });
    await expect(async () => {
      // A "Leave" prompt from the previous attempt's click blocks the menu: confirm it.
      if (await this.leaveButton.isVisible()) {
        await this.leaveButton.click();
      } else {
        if (groupItem && (await groupItem.getAttribute("aria-expanded")) !== "true") {
          await groupItem.click({ timeout: 5_000 });
        }
        await linkItem.click({ timeout: 2_000 });
      }
      await expect(this.page).toHaveURL(new RegExp(`${path}(\\?|$)`), { timeout: 5_000 });
    }).toPass({ timeout: 45_000 });
  }
}
