import { Page, expect } from "@playwright/test";
import { ProfileForm } from "../../../components/profileForm.component";

export class ProfilePoliciesPage {
  constructor(private page: Page) {}

  /** Filters the open profile's policies list. */
  async searchPolicy(searchTerm: string) {
    const searchInput = this.page.getByRole("textbox", { name: "Search" });
    await searchInput.fill(searchTerm);
    await searchInput.press("Enter");
  }

  /** Flips the policy's switch, saves, and checks the switch kept its new state. */
  async togglePolicySwitch(policyName: string) {
    const switchLocator = this.page
      .getByRole("listitem")
      .filter({ hasText: policyName })
      .getByRole("switch");

    await expect(
      switchLocator,
      `Policy "${policyName}" not found in this profile's policies`
    ).toBeVisible();
    const target = String((await switchLocator.getAttribute("aria-checked")) !== "true");

    // Flipped again if the profile reload resets the switch before the save
    await new ProfileForm(this.page).applyAndSave(async () => {
      if ((await switchLocator.getAttribute("aria-checked")) !== target) {
        await switchLocator.click();
      }
      await expect(switchLocator).toHaveAttribute("aria-checked", target);
    });
  }

  async navigateToPersonalPolicies() {
    await this.page.getByRole("tab", { name: "Personal Policies" }).click();
  }
}
