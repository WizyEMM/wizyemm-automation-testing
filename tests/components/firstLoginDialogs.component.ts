import { Page, Locator, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

/** What the "Before you start..." terms dialog looked like when the login accepted it. */
export type TermsCheck = {
  privacyPolicyLink: string | null;
  eulaLink: string | null;
  acceptDisabledBeforeChecks: boolean;
  acceptEnabledAfterChecks: boolean;
  hiddenAfterAccept: boolean;
  screenshot: string;
};

/** What the "New Release" modal looked like when the setup dismissed it. */
export type NewReleaseCheck = {
  message: string;
  shownAgainAfterReload: boolean;
  screenshot: string;
};

/**
 * What the first page load of this run saw. Both dialogs show only once (terms: once per
 * account; New Release: once per minor version), so globalSetup handles them before any
 * test runs and records them here for the dashboard tests to check.
 */
export type FirstLoginRecord = {
  env: string;
  recordedAt: string;
  terms?: TermsCheck;
  newRelease?: NewReleaseCheck;
};

const RECORD_DIR = path.resolve(__dirname, "../../user/.auth");
const envName = () => process.env.TEST_ENV || "default";
const recordFile = () => path.join(RECORD_DIR, `first-login-${envName()}.json`);

/** Starts a fresh record for this run, so a test never reads a previous run's result. */
export function resetFirstLoginRecord(): void {
  fs.mkdirSync(RECORD_DIR, { recursive: true });
  const record: FirstLoginRecord = { env: envName(), recordedAt: new Date().toISOString() };
  fs.writeFileSync(recordFile(), JSON.stringify(record, null, 2));
}

export function saveFirstLoginRecord(update: Partial<FirstLoginRecord>): void {
  const record = { ...readFirstLoginRecord(), ...update };
  fs.mkdirSync(RECORD_DIR, { recursive: true });
  fs.writeFileSync(recordFile(), JSON.stringify(record, null, 2));
}

export function readFirstLoginRecord(): FirstLoginRecord | undefined {
  if (!fs.existsSync(recordFile())) return undefined;
  return JSON.parse(fs.readFileSync(recordFile(), "utf-8"));
}

/** Time the app gets to show the New Release modal after the dashboard loads. */
const NEW_RELEASE_WAIT_MS = 10_000;

/** The dialogs an admin can get when opening the console: terms acceptance and New Release. */
export class FirstLoginDialogs {
  readonly termsDialog: Locator;
  readonly newReleaseDialog: Locator;

  constructor(private readonly page: Page) {
    this.termsDialog = page.getByRole("dialog", { name: "Before you start..." });
    this.newReleaseDialog = page.getByRole("dialog", { name: "New Release" });
  }

  /** Ticks both agreements and accepts, recording that Accept stays disabled until both are ticked. */
  async acceptTerms(): Promise<TermsCheck> {
    const dialog = this.termsDialog;
    const acceptButton = dialog.getByRole("button", { name: "Accept" });
    await expect(dialog).toBeVisible();

    const screenshot = path.join(RECORD_DIR, `first-login-${envName()}-terms.png`);
    await this.page.screenshot({ path: screenshot });

    const privacyPolicyLink = await dialog
      .getByRole("link", { name: "Privacy Policy" })
      .getAttribute("href")
      .catch(() => null);
    const eulaLink = await dialog
      .getByRole("link", { name: "End User License Agreement" })
      .getAttribute("href")
      .catch(() => null);

    const acceptDisabledBeforeChecks = await acceptButton.isDisabled();
    await dialog.getByRole("checkbox", { name: "Accept Privacy and Security Policy" }).check();
    await dialog.getByRole("checkbox", { name: "Accept End User License Agreement" }).check();
    const acceptEnabledAfterChecks = await acceptButton.isEnabled();

    await acceptButton.click();
    const hiddenAfterAccept = await dialog
      .waitFor({ state: "hidden", timeout: 15_000 })
      .then(() => true, () => false);
    // Accept saves to Firestore, then the app opens the dashboard itself. Navigating away
    // before that cancels the save and the dialog shows again on the next login.
    await this.page.waitForURL(/dashboard/, { timeout: 30_000 }).catch(() => {});

    return {
      privacyPolicyLink,
      eulaLink,
      acceptDisabledBeforeChecks,
      acceptEnabledAfterChecks,
      hiddenAfterAccept,
      screenshot,
    };
  }

  /**
   * On the dashboard, waits for the New Release modal. If it shows, records its message,
   * clicks Dismiss, reloads and records whether it came back. Returns undefined when it
   * didn't show (no new minor version for this admin).
   */
  async dismissNewReleaseIfShown(): Promise<NewReleaseCheck | undefined> {
    const shown = await this.newReleaseDialog
      .waitFor({ state: "visible", timeout: NEW_RELEASE_WAIT_MS })
      .then(() => true, () => false);
    if (!shown) return undefined;

    const screenshot = path.join(RECORD_DIR, `first-login-${envName()}-new-release.png`);
    await this.page.screenshot({ path: screenshot });
    const message = (await this.newReleaseDialog.innerText()).replace(/\s+/g, " ").trim();

    // Dismiss saves the version to Firestore; reloading before the save finishes cancels it.
    // Wait for the write that carries releaseVersion: Firestore may first send a handshake
    // request on the same channel, and reloading after only that one loses the save.
    const saved = this.page
      .waitForResponse(
        (r) =>
          r.url().includes("Firestore/Write/channel") &&
          r.request().method() === "POST" &&
          decodeURIComponent(r.request().postData() ?? "").includes("releaseVersion"),
        { timeout: 15_000 }
      )
      .catch(() => console.warn("⚠ Did not see the New Release dismiss being saved to Firestore"));
    await this.newReleaseDialog.getByRole("button", { name: "Dismiss" }).click();
    await expect(this.newReleaseDialog).toBeHidden();
    await saved;

    await this.page.reload({ waitUntil: "domcontentloaded" });
    const shownAgainAfterReload = await this.newReleaseDialog
      .waitFor({ state: "visible", timeout: NEW_RELEASE_WAIT_MS })
      .then(() => true, () => false);
    if (shownAgainAfterReload) {
      await this.newReleaseDialog.getByRole("button", { name: "Dismiss" }).click();
    }

    return { message, shownAgainAfterReload, screenshot };
  }
}
