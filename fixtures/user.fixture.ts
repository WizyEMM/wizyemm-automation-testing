import { faker } from "@faker-js/faker";
import { test as base, expect } from "../tests/_base/jamfTest";
import config from "../utils/env";
import { UserConfigurationPage } from "../tests/configuration/userconfiguration.page";
import { userConfigurationData } from "../tests/configuration/userconfigurationdata";

/** Data for a user the test creates. Any user with this email is deleted after the test, even when it fails. */
export type TestUser = {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
};

type UserFixtures = {
  newUser: TestUser;
};

const toSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * "auto.maria.k3f9x" / "auto.maria.cole.k3f9x@example.com".
 * The "auto." prefix marks leftovers; example.com is reserved and never receives mail.
 */
export function buildTestUser(): TestUser {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const id = faker.string.alphanumeric({ length: 5, casing: "lower" });
  return {
    username: `auto.${toSlug(firstName)}.${id}`,
    password: userConfigurationData.user.password,
    firstName,
    lastName,
    email: `auto.${toSlug(firstName)}.${toSlug(lastName)}.${id}@example.com`,
  };
}

/**
 * Own time limit for the cleanup, separate from the test's. Otherwise a test
 * that fails by timing out leaves no time to delete its user.
 */
const USER_FIXTURE_TIMEOUT_MS = 60_000;

export const test = base.extend<UserFixtures>({
  newUser: [
    async ({ page }, use) => {
      const user = buildTestUser();

      await use(user);

      // Cleanup: runs after the test, pass or fail. A cleanup error is logged,
      // not reported as a test failure; the "auto." name makes it easy to spot.
      try {
        const users = new UserConfigurationPage(page);
        await page.keyboard.press("Escape"); // close a dialog a failed test may have left open
        await page.goto(`${config.baseUrl}/dashboard`);
        await users.waitForSideMenu();
        await users.navigateToUsers();
        if ((await users.searchUserByEmail(user.email)) > 0) {
          await users.deleteUser(user.username);
        }
      } catch (error) {
        console.warn(`Could not delete test user "${user.username}":`, error);
      }
    },
    { timeout: USER_FIXTURE_TIMEOUT_MS },
  ],
});

export { expect };
