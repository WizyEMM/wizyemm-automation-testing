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

  test("searchPolicy - Search for an existing device policy", {
    tag: ["@regression"],
    annotation: { type: "Wizy Bin", description: "EMM-TC122" },
  }, async ({ fmProfile }) => {
    const { term, policies, sections } = ProfileData.policySearch.bluetooth;

    await fmProfile.open();
    await profilePolicies.expectSections({ shown: [...sections.shown, ...sections.hidden], hidden: [] });

    await profilePolicies.searchPolicy(term);
    await profilePolicies.expectPolicies(policies);
    await profilePolicies.expectSections(sections);
  });

  test("searchNoResult - Search for a non-existent device policy", {
    tag: ["@regression"],
    annotation: { type: "Wizy Bin", description: "EMM-TC123" },
  }, async ({ fmProfile }) => {
    await fmProfile.open();
    await profilePolicies.searchPolicy(ProfileData.policySearch.nonExistentTerm);
    await profilePolicies.expectNoPoliciesFound(ProfileData.policySearch.nonExistentTerm);
  });

  test("clearSearch - Clear the policy search", {
    tag: ["@regression"],
    annotation: { type: "Wizy Bin", description: "EMM-TC124" },
  }, async ({ fmProfile }) => {
    await fmProfile.open();
    const allPolicies = await profilePolicies.getPolicyNames();

    await profilePolicies.searchPolicy(ProfileData.policySearch.nonExistentTerm);
    await profilePolicies.expectNoPoliciesFound(ProfileData.policySearch.nonExistentTerm);

    await profilePolicies.clearSearch();
    await profilePolicies.expectPolicies(allPolicies);
  });

  test("toggleSave - Toggle device policies and save", {
    tag: ["@regression"],
    annotation: { type: "Wizy Bin", description: "EMM-TC125" },
  }, async ({ fmProfile }) => {
    const policies = [
      ProfileData.policies.deviceCameraDisabled,
      ProfileData.policies.screenCaptureDisabled,
    ];

    await fmProfile.open();
    await profilePolicies.toggleEachSwitchAndBack();

    await profilePolicies.expectPoliciesOff(policies);
    await profilePolicies.enablePoliciesAndSave(policies);
    await profilePolicies.expectPoliciesOnAfterReload(policies);
  });
});
