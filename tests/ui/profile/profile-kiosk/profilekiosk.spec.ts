import { faker } from "@faker-js/faker";
import { test, expect } from "../../../fixtures/profile.fixture";
import { KioskPage } from "../../../pages/profile/profilekiosk.page";
import { ProfileData } from "../../../data/profile/profiledata";

test.describe("Profile Kiosk Tests", () => {
  let kioskPage: KioskPage;

  // fmProfile creates a Fully managed profile and deletes it after each test, even on timeout.
  test.beforeEach(async ({ page, fmProfile }) => {
    kioskPage = new KioskPage(page);
    await fmProfile.open();
    await kioskPage.selectMultiApplicationKiosk();
    await kioskPage.navigateToKioskTab();
  });

  test("kioskTracks - cycles through all track modes", {tag: [`@regression`]}, async ({ page }) => {
    await kioskPage.clickTracksButton();
    const tracks = await kioskPage.getAvailableTracks();
    const initial = tracks.length >= 2 ? await kioskPage.getSelectedTrack(tracks) : "";
    // Close the dialog before a possible skip, so the cleanup can leave the page
    await page.getByRole("button", { name: "Cancel" }).click();
    test.skip(
      tracks.length < 2,
      `Kiosk app has ${tracks.length} track(s) on this instance; at least 2 are needed to switch`
    );

    const results = await kioskPage.performMultipleCycles(
      () => kioskPage.cycleTracks(tracks),
      tracks.length
    );

    // Each step moves to the next track; after a full cycle it is back where it started
    const start = tracks.indexOf(initial);
    const expected = results.map((_, i) => tracks[(start + 1 + i) % tracks.length]);
    expect(results).toEqual(expected);
    expect(results[results.length - 1]).toBe(initial);
  });

  test("kioskNavigationButtons - cycles through navigation button modes", {tag: [`@regression`]}, async ({
    page,
  }) => {
    const modes = ProfileData.kiosk.navigationButtons;

    const results = await kioskPage.performMultipleCycles(
      () => kioskPage.cycleNavigationButtons(modes),
      modes.length
    );
    const [a, b, c] = results;

    const expectedModes = [
      modes[(modes.indexOf(a) + 1) % modes.length],
      modes[(modes.indexOf(a) + 2) % modes.length],
      a,
    ];
    expect([b, c, a]).toEqual(expectedModes);
  });

  test("kioskPowerButton - toggles power button availability", {tag: [`@regression`]}, async ({
    page,
  }) => {
    const modes = ProfileData.kiosk.powerButton;

    const results = await kioskPage.performMultipleCycles(
      () => kioskPage.cyclePowerButton(modes),
      modes.length
    );
    const [a, b] = results;

    const expectedModes = [modes[(modes.indexOf(a) + 1) % modes.length], a];
    expect([b, a]).toEqual(expectedModes);
  });

  test("kioskDisplayError - toggles display error messages", {tag: [`@regression`]}, async ({
    page,
  }) => {
    const modes = ProfileData.kiosk.displayError;

    const results = await kioskPage.performMultipleCycles(
      () => kioskPage.cycleDisplayError(modes),
      modes.length
    );
    const [a, b] = results;

    const expectedModes = [modes[(modes.indexOf(a) + 1) % modes.length], a];
    expect([b, a]).toEqual(expectedModes);
  });

  test("kioskStatusBarInfo - cycles through status bar information modes", {tag:[`@smoke`,`@regression`]}, async ({
    page,
  }) => {
    const modes = ProfileData.kiosk.statusBarInfo;

    const results = await kioskPage.performMultipleCycles(
      () => kioskPage.cycleStatusBarInfo(modes),
      modes.length
    );
    const [a, b, c] = results;

    const expectedModes = [
      modes[(modes.indexOf(a) + 1) % modes.length],
      modes[(modes.indexOf(a) + 2) % modes.length],
      a,
    ];
    expect([b, c, a]).toEqual(expectedModes);
  });

  test("kioskDisplay - configures display settings with random values", {tag:[`@smoke`, `@regression`]}, async ({
    page,
  }) => {
    const randomColor = ProfileData.kiosk.generateRandomColor();
    const bannerText = faker.lorem.words(3);
    const gridRows = Number(await kioskPage.getGridRowInput().inputValue());

    await kioskPage.configureDisplay({
      increaseValue: true,
      bottomBanner: true,
      bannerText,
      bannerColor: randomColor,
    });

    // Reload so the checks read the saved profile, not the unsaved form.
    await page.reload();
    await kioskPage.navigateToKioskTab();
    await expect(kioskPage.getGridRowInput()).toHaveValue(String(gridRows + 1));
    await expect(kioskPage.getBottomBannerSwitch()).toHaveAttribute("aria-checked", "true");
    await expect(kioskPage.getBottomBannerTextInput()).toHaveValue(bannerText);
  });
});
