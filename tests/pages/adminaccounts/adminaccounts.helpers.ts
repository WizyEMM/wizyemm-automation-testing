import { Page, expect } from "@playwright/test";
import { faker } from "@faker-js/faker";
import { adminAccountsData } from "../../data/adminaccounts/adminaccountsdata";

/** Random first/last name, e.g. { firstName: "Maria", lastName: "Okafor" }. */
export function buildAdminName(): { firstName: string; lastName: string } {
  return {
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
  };
}

/** Unique test email, e.g. automationaccount+k3f9x2m1qa@wizyemmdev.com. */
export function buildAdminEmail(): string {
  const { prefix, domain } = adminAccountsData.testEmail;
  return `${prefix}${faker.string.alphanumeric({ length: 10, casing: "lower" })}${domain}`;
}

/** A test admin with a random name and unique email, plus the role data passed in. */
export function buildAdminUser<T extends { password: string; role: string }>(
  roleData: T
): T & { firstName: string; lastName: string; email: string } {
  return { ...roleData, ...buildAdminName(), email: buildAdminEmail() };
}

export async function waitForAdminTable(page: Page): Promise<void> {
  const spinner = page.locator(".ant-spin-spinning");
  await spinner.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  const firstRow = page.getByRole("row").nth(1);

  await expect(firstRow).toBeVisible();
}

export async function waitForAdminSuccessMessage(
  page: Page,
  message: string,
  timeout: number = 10_000
): Promise<void> {
  await page.waitForSelector(`text=${message}`, {
    state: "visible",
    timeout,
  });
}

async function openAdminFilterDropdown(
  page: Page,
  filterName: string
): Promise<void> {
  await page.waitForLoadState("domcontentloaded");
  await page
  //change to columnheader 
    .getByRole("columnheader", { name: filterName })
    .getByRole("button")
    .click();
}

async function setAdminFilterOption(
  page: Page,
  optionName: string,
  shouldBeChecked: boolean
): Promise<void> {
  const menuItem = page.getByRole("menuitem", {
    name: optionName,
    exact: true,
  });
  const checkbox = menuItem.getByLabel("");
  await checkbox.setChecked(shouldBeChecked);
}

export async function applyAdminRoleFilters(
  page: Page,
  filterName: string,
  filters: readonly string[]
): Promise<void> {
  let previous: string | null = null;

  for (const current of filters) {
    await openAdminFilterDropdown(page, filterName);

    if (previous) {
      await setAdminFilterOption(page, previous, false);
    }

    await setAdminFilterOption(page, current, true);
    await page.getByRole("button", { name: "OK" }).click();
    await waitForAdminTable(page);

    previous = current;
  }
}

export async function resetAdminFilters(
  page: Page,
  filterName: string
): Promise<void> {
  await openAdminFilterDropdown(page, filterName);
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "OK" }).click();
  await waitForAdminTable(page);
}
