import { Page, Locator, expect } from "@playwright/test";

/** How long to wait for the profile reload before going on without it. */
const RELOAD_TIMEOUT_MS = 15_000;
/** How long save() waits for the profile update. */
const SAVE_TIMEOUT_MS = 30_000;
/** How long one applyAndSave attempt waits for the update before trying again. */
const ATTEMPT_SAVE_TIMEOUT_MS = 10_000;
/** How long applyAndSave keeps retrying a change that was wiped. */
const APPLY_TIMEOUT_MS = 40_000;

/**
 * The form on a profile's pages (Policies, Applications, Kiosk, Configuration, ...).
 *
 * After a profile opens and after each save, the app reloads the profile: it
 * re-reads the profile and then its QR code (GET /api/v1/qrcodes/{id}). When that
 * lands, the form resets to the saved values. A change made before then is wiped,
 * and Save then sends nothing, so a test waiting for the save hangs.
 *
 * So: wait for the reload after opening a profile and after each save, and use
 * applyAndSave() to make a change again if the reload still wiped it.
 */
export class ProfileForm {
  constructor(private readonly page: Page) {}

  /**
   * Starts waiting for the profile reload. Call it before the action that
   * triggers the reload (open, save), then await it before the next change.
   * Resolves after 15s if no reload comes, so a missing reload never hangs a test.
   */
  waitForReload(): Promise<void> {
    return this.page
      .waitForResponse(
        (resp) =>
          resp.url().includes("/api/v1/qrcodes/") &&
          resp.request().method() === "GET",
        { timeout: RELOAD_TIMEOUT_MS }
      )
      .then(
        () => undefined,
        () => undefined
      );
  }

  /** Clicks Save, then waits for the profile update and the reload after it. */
  async save(
    saveButton: Locator = this.page.getByRole("button", { name: "Save" }),
    timeout: number = SAVE_TIMEOUT_MS
  ): Promise<void> {
    // Start waiting before the click, or a fast response is missed.
    // The Enrollment tab saves to the profile's QR code, the other tabs to the profile.
    const updated = this.page.waitForResponse(
      (resp) =>
        (resp.url().includes("/api/v1/profiles/") ||
          resp.url().includes("/api/v1/qrcodes/")) &&
        (resp.status() === 200 || resp.status() === 204) &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT"),
      { timeout }
    );
    const reloaded = this.waitForReload();
    await saveButton.click();
    await updated;
    await reloaded;
  }

  /**
   * Makes a change and saves it. If the profile reload wipes the change, Save
   * sends nothing; then the change is made and saved again.
   * `apply` must be safe to run again: set the wanted value (skip it if it is
   * already set) and check that the form shows it.
   */
  async applyAndSave(
    apply: () => Promise<void>,
    saveButton: Locator = this.page.getByRole("button", { name: "Save" })
  ): Promise<void> {
    await expect(async () => {
      await apply();
      await this.save(saveButton, ATTEMPT_SAVE_TIMEOUT_MS);
    }).toPass({ timeout: APPLY_TIMEOUT_MS });
  }
}
