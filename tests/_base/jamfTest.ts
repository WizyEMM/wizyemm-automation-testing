/**
 * Shared test base — keeps user-jamf.json in sync with the rotating Auth0
 * refresh token so sequential Jamf tests can hand off a live session.
 *
 * Why this is needed (and only for Jamf): the Jamf Auth0 API issues 5-minute
 * access tokens. During a run the Auth0 SPA SDK silently refreshes them, and
 * each refresh ROTATES the refresh token (old one invalidated). The normal
 * instance uses 1-hour tokens, so a whole run finishes before any refresh
 * happens — its static storageState never goes stale. On Jamf the rotation
 * happens constantly, so every rotation must be persisted or the next test
 * loads a dead token and lands on the login page.
 *
 * The rotation happens during page load (goto). We snapshot storageState
 * IMMEDIATELY after each app navigation — not at test teardown — because a
 * test that times out is torn down before teardown can run, which would lose
 * the rotation. Saving right after goto banks it within the first few seconds
 * of the test, before the body can time out. Teardown still saves as a
 * backstop for any late rotation.
 *
 * For non-Jamf TEST_ENV values the login saved by globalSetup lasts about an
 * hour, which a full CI run outlasts. When an app page opens on the login
 * screen, the test logs in again, saves the new session to user.json and
 * reopens the page.
 */

import {
  test as base,
  expect,
  type BrowserContext,
  type Frame,
  type Page,
  type Request,
} from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import config from "../../utils/env";
import { performLogin } from "../../utils/authManager";
import { SideMenu } from "../../components/sideMenu.component";

const JAMF_STORAGE_STATE = path.resolve(
  __dirname,
  "../../user/.auth/user-jamf.json"
);

const STORAGE_STATE = path.resolve(__dirname, "../../user/.auth/user.json");

const FIREBASE_TOKEN_TIMEOUT_MS = 15_000;
const SESSION_CHECK_TIMEOUT_MS = 15_000;
const ADMIN_ME_PATH = "/api/v1/administrators/me";
const RELOGIN_EXTRA_TIME_MS = 60_000;
const NETWORK_IDLE_TIMEOUT_MS = 12_000;

function isAppUrl(currentUrl: string): boolean {
  try {
    return new URL(currentUrl).origin === new URL(config.baseUrl).origin;
  } catch {
    return false;
  }
}

async function saveStorageStateIfAuthenticated(
  context: BrowserContext
): Promise<void> {
  try {
    const state = await context.storageState();
    const stillAuthenticated = state.cookies.some(
      (c) => c.name.includes("is.authenticated") && c.value === "true"
    );
    if (stillAuthenticated) {
      fs.writeFileSync(JAMF_STORAGE_STATE, JSON.stringify(state, null, 2));
    }
  } catch {
  }
}

/**
 * The login saved by globalSetup lasts about an hour, but a full CI run takes longer.
 * Tests that start after that land on the login screen. Returns true when the page
 * shows the login screen.
 *
 * Listens to page events instead of using waitFor*, so a healthy session leaves no
 * timed-out actions in the trace: the app's signed-in /administrators/me request
 * means the session is fine. Only when that request doesn't come does it look for
 * the login screen, once.
 */
async function landedOnLoginScreen(page: Page, navigated: Promise<unknown>): Promise<boolean> {
  const signedIn = await new Promise<boolean>((resolve) => {
    const onRequest = (request: Request) => {
      if (request.url().includes(ADMIN_ME_PATH) && request.headers()["authorization"]) finish(true);
    };
    const onNavigated = (frame: Frame) => {
      // Left the app, e.g. redirected to the Auth0 login page.
      if (frame === page.mainFrame() && frame.url() !== "about:blank" && !isAppUrl(frame.url())) {
        finish(false);
      }
    };
    const timer = setTimeout(() => finish(false), SESSION_CHECK_TIMEOUT_MS);
    function finish(result: boolean) {
      clearTimeout(timer);
      page.off("request", onRequest);
      page.off("framenavigated", onNavigated);
      resolve(result);
    }
    page.on("request", onRequest);
    page.on("framenavigated", onNavigated);
  });
  if (signedIn) return false;

  await navigated.catch(() => {});
  if (!isAppUrl(page.url())) return true;
  return page.getByRole("button", { name: "Log in" }).isVisible().catch(() => false);
}

/** Logs in again on this page and saves the new session so later tests start signed in. */
async function logInAgain(page: Page): Promise<void> {
  console.warn("Session expired (login screen shown), logging in again...");
  // The login is not part of what the test checks, so don't let it eat the test's time.
  const info = base.info();
  info.setTimeout(info.timeout + RELOGIN_EXTRA_TIME_MS);
  // Only user.json is updated here; the auth cache stays as globalSetup left it.
  await performLogin(page, config.email, config.password, { saveCache: false });
  await page.context().storageState({ path: STORAGE_STATE });
}

export const test = base.extend<{ sideMenu: SideMenu }>({
  /** The app's left side menu; open pages with sideMenu.open({ group, link, path }). */
  sideMenu: async ({ page }, use) => {
    await use(new SideMenu(page));
  },

  page: async ({ page }, use) => {
    // globalSetup dismisses the New Release modal, but if it shows during a test
    // (e.g. a new version deployed mid-run), dismiss it so it doesn't block the test.
    const newRelease = page.getByRole("dialog", { name: "New Release" });
    await page.addLocatorHandler(newRelease, async () => {
      await newRelease.getByRole("button", { name: "Dismiss" }).click();
    });

    if (process.env.TEST_ENV === "jamf") {
      const originalGoto = page.goto.bind(page);
      page.goto = async (url, opts) => {
        const response = await originalGoto(url, opts);
        if (isAppUrl(page.url())) {
          await page
            .waitForFunction(
              () => (window as any).FIREBASE_TOKEN !== undefined,
              undefined,
              { timeout: FIREBASE_TOKEN_TIMEOUT_MS }
            )
            .catch(() => {
            });
          await page
            .waitForLoadState("networkidle", {
              timeout: NETWORK_IDLE_TIMEOUT_MS,
            })
            .catch(() => {
            });
          await saveStorageStateIfAuthenticated(page.context());
        }
        return response;
      };

      page.on("framenavigated", (frame) => {
        if (frame !== page.mainFrame()) return;
        if (!isAppUrl(frame.url())) return;
        void saveStorageStateIfAuthenticated(page.context());
      });
    } else {
      const originalGoto = page.goto.bind(page);
      let loggingIn = false;
      page.goto = async (url, opts) => {
        if (loggingIn || !isAppUrl(new URL(url, config.baseUrl).href)) {
          return originalGoto(url, opts);
        }
        const navigation = originalGoto(url, opts);
        const loginScreen = landedOnLoginScreen(page, navigation);
        const response = await navigation;
        if (!(await loginScreen)) return response;
        loggingIn = true;
        try {
          await logInAgain(page);
        } finally {
          loggingIn = false;
        }
        return originalGoto(url, opts);
      };
    }
    await use(page);
  },

  context: async ({ context }, use) => {
    await use(context);
    if (process.env.TEST_ENV !== "jamf") return;
    await saveStorageStateIfAuthenticated(context);
  },
});

export { expect };
