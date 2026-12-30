import { Page, Locator, expect, test } from "@playwright/test";
import { adminAccountsData } from "../../data/adminaccounts/adminaccountsdata";
import { waitForAdminTable } from "../../pages/adminaccounts/adminaccounts.helpers";

/**
 * "Custom Table Settings" popover of the Admin Accounts table.
 * Clicking a column name toggles its checkbox and moves it between "Columns to display"
 * and "Columns available". The choice is saved per user, so always restore defaults after.
 */
export class AdminAccountsColumns {
  private readonly page: Page;
  private readonly settingsButton: Locator;
  private readonly popover: Locator;
  private readonly displayList: Locator;
  private readonly availableList: Locator;
  private readonly tableHeaders: Locator;

  constructor(page: Page) {
    const { settingsButton, displayHeading } = adminAccountsData.columns;

    this.page = page;
    this.settingsButton = page.getByRole("button", { name: settingsButton });
    this.popover = page
      .getByRole("tooltip")
      .filter({ has: page.getByRole("heading", { name: displayHeading }) });
    // The two lists have no labels of their own (the headings sit beside them),
    // so they're picked by position: "Columns to display" first, "Columns available" second.
    this.displayList = this.popover.getByRole("tree").nth(0);
    this.availableList = this.popover.getByRole("tree").nth(1);
    // The first header is the "Select all" checkbox column, not a data column.
    this.tableHeaders = page
      .getByRole("columnheader")
      .filter({ hasNot: page.getByRole("checkbox") });
  }

  // ---------- Scenario ----------

  /** Hides columns, then Restore Defaults brings them back. Always leaves the defaults in place. */
  async verifyCustomizeColumns(defaults: readonly string[], toHide: readonly string[]): Promise<void> {
    const shown = defaults.filter((column) => !toHide.includes(column));

    try {
      await test.step("start from the default columns", async () => {
        // Only save defaults if an earlier run left the table changed: two saves close together
        // can race (the older save's sync arrives last and puts the table back).
        if (!(await this.showsOnly(defaults))) await this.restoreDefaults();
        await this.verifyLists(defaults, []);
        await this.verifyTableColumns(defaults);
      });

      await test.step(`hide ${toHide.join(", ")}`, async () => {
        for (const column of toHide) await this.toggleColumn(column);
        await this.verifyLists(shown, toHide);
        await this.apply();
        await this.verifyTableColumns(shown);
      });

      await test.step("Restore Defaults brings back the default columns in order", async () => {
        await this.restoreDefaults();
        await this.verifyTableColumns(defaults);
      });
    } finally {
      // Only save again if a failed step left the table changed (back-to-back saves can race).
      if (await this.showsOnly(defaults)) await this.close();
      else await this.restoreDefaults();
    }
  }

  // ---------- Actions ----------

  async open(): Promise<void> {
    if (await this.popover.isVisible()) return;
    await this.settingsButton.click();
    await expect(this.popover).toBeVisible();
    await this.waitForPopoverToSettle();
  }

  /**
   * The popover animates in; clicks during that can miss, so wait until its position stops changing.
   * Polls a true/false check so retries don't show up as failed steps in the report.
   */
  private async waitForPopoverToSettle(): Promise<void> {
    await expect
      .poll(
        async () => {
          const before = await this.popover.boundingBox();
          await new Promise((resolve) => setTimeout(resolve, 100));
          const after = await this.popover.boundingBox();
          return JSON.stringify(before) === JSON.stringify(after);
        },
        { message: "popover stops moving", timeout: 5_000 }
      )
      .toBe(true);
  }

  /** The settings button toggles the popover, so clicking it again closes it. */
  async close(): Promise<void> {
    if (!(await this.popover.isVisible())) return;
    await this.settingsButton.click();
    await expect(this.popover).toBeHidden();
  }

  /**
   * Clicking the name toggles the column's checkbox and moves it to the other list.
   * Waits until it lands there; a click during the popover's open animation can be missed,
   * so the click is retried, but only while the column is still in its original list.
   */
  async toggleColumn(column: string): Promise<void> {
    await this.open();
    const inDisplay = (await this.displayList.getByText(column, { exact: true }).count()) > 0;
    const from = (inDisplay ? this.displayList : this.availableList).getByText(column, { exact: true });
    const to = (inDisplay ? this.availableList : this.displayList).getByText(column, { exact: true });

    await expect(async () => {
      if ((await from.count()) > 0) await from.click();
      await expect(to).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 10_000 });
  }

  /**
   * Clicks Apply and waits for the save to finish:
   * - Firestore accepts the write carrying this table's columns (otherwise a write still in flight
   *   when the test ends can land during the next test and revert its columns);
   * - the "Table settings updated" toast shows;
   * - the buttons leave their loading state ("loading Apply" → "Apply").
   * Then closes the popover: a second Apply in the same open popover is ignored by the app.
   */
  async apply(): Promise<void> {
    const { savedMessage, settingsField } = adminAccountsData.columns;
    const written = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("Firestore/Write/channel") &&
        resp.request().method() === "POST" &&
        decodeURIComponent(resp.request().postData() ?? "").includes(settingsField),
      { timeout: 15_000 }
    );

    await this.popover.getByRole("button", { name: "Apply", exact: true }).click();
    expect((await written).ok()).toBe(true);
    await expect(this.page.getByText(savedMessage).first()).toBeVisible();
    await expect(this.popover.getByRole("button", { name: /loading/ })).toHaveCount(0, { timeout: 15_000 });
    await waitForAdminTable(this.page);
    await this.close();
  }

  /** Restore Defaults, then Apply, so the saved choice is reset too. */
  async restoreDefaults(): Promise<void> {
    await this.open();
    await this.popover.getByRole("button", { name: "Restore Defaults" }).click();
    await this.apply();
  }

  // ---------- Assertions ----------

  /** True when "Columns to display" holds exactly these columns, in order, and nothing is available. */
  private async showsOnly(columns: readonly string[]): Promise<boolean> {
    await this.open();
    const display = (await this.displayList.innerText()).split("\n").map((c) => c.trim()).filter(Boolean);
    const available = (await this.availableList.innerText()).trim();
    return available === "" && display.join("|") === columns.join("|");
  }

  /** Table columns, in order. */
  async verifyTableColumns(expected: readonly string[]): Promise<void> {
    await expect(this.tableHeaders).toHaveText([...expected]);
  }

  async verifyLists(display: readonly string[], available: readonly string[]): Promise<void> {
    await this.open();
    for (const column of display) {
      await expect(this.displayList.getByText(column, { exact: true })).toBeVisible();
    }
    for (const column of available) {
      await expect(this.availableList.getByText(column, { exact: true })).toBeVisible();
    }
    for (const column of available) {
      await expect(this.displayList.getByText(column, { exact: true })).toHaveCount(0);
    }
  }
}
