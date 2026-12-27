import { test } from "../../../fixtures/profile.fixture";
import { ProfilePoliciesPage } from "../../../pages/profile/profilepolicies.page";
import { ProfileData } from "../../../data/profile/profiledata";

test.describe.configure({ timeout: 60_000 });

test.describe("Profile Policies Tests", () => {
  let profilePolicies: ProfilePoliciesPage;

  // The profile fixtures sign in, create the profile and delete it after each test.
  test.beforeEach(async ({ page }) => {
    profilePolicies = new ProfilePoliciesPage(page);
  });

  test("modifyFM - Fully Managed profile policies", {tag:[`@regression`]}, async ({ fmProfile }) => {
    await fmProfile.open();
    await profilePolicies.searchPolicy("Bluetooth");
    await profilePolicies.togglePolicySwitch(ProfileData.policies.bluetoothPolicy);
  });

  test("modifyCOPE - COPE profile policies", {tag:[`@regression`]}, async ({ copeProfile }) => {
    await copeProfile.open();
    await profilePolicies.searchPolicy("Bluetooth");
    await profilePolicies.togglePolicySwitch(ProfileData.policies.bluetoothPolicy);

    await profilePolicies.navigateToPersonalPolicies();
    await profilePolicies.togglePolicySwitch(ProfileData.policies.cameraDisabled);
  });

  test("modifyBYOD - BYOD profile policies", {tag:[`@regression`]}, async ({ byodProfile }) => {
    await byodProfile.open();
    await profilePolicies.searchPolicy("screen capture");
    await profilePolicies.togglePolicySwitch(ProfileData.policies.screenCaptureDisabled);
  });
});
