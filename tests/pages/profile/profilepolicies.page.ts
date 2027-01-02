import { Page, expect } from "@playwright/test";
import { ProfileForm } from "../../components/profileForm.component";
import { profilePoliciesLocators } from "./profilepolicies.locators";

export class ProfilePoliciesPage {
  private readonly locators: ReturnType<typeof profilePoliciesLocators>;

  constructor(private page: Page) {
    this.locators = profilePoliciesLocators(page);
  }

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

  /** Names of all listed policies, in page order. */
  async getPolicyNames(): Promise<string[]> {
    await expect(this.locators.policyNames).not.toHaveCount(0);
    return this.locators.policyNames.allTextContents();
  }

  /** Checks the list shows exactly these policies, in this order. */
  async expectPolicies(policyNames: string[]) {
    await expect(this.locators.policyNames).toHaveText(policyNames);
  }

  async expectSections(sections: { shown: string[]; hidden: string[] }) {
    for (const title of sections.shown) {
      await expect(this.locators.sectionTitle(title)).toBeVisible();
    }
    for (const title of sections.hidden) {
      await expect(this.locators.sectionTitle(title)).toBeHidden();
    }
  }

  /** Checks the search found nothing and the page still works. */
  async expectNoPoliciesFound(searchTerm: string) {
    await expect(this.locators.noPoliciesMessage).toBeVisible();
    await expect(this.locators.policyNames).toHaveCount(0);
    await expect(this.locators.searchInput).toHaveValue(searchTerm);
    await expect(this.locators.searchInput).toBeEditable();
  }

  /** Clears the search with the x icon in the search box. */
  async clearSearch() {
    await this.locators.clearSearchButton.click();
    await expect(this.locators.searchInput).toHaveValue("");
    await expect(this.locators.noPoliciesMessage).toBeHidden();
  }

  /** Flips every on/off policy and flips it back, checking the switch follows each click. */
  async toggleEachSwitchAndBack() {
    await expect(this.locators.switchPolicyNames).not.toHaveCount(0);
    const policyNames = await this.locators.switchPolicyNames.allTextContents();

    for (const policyName of policyNames) {
      const policySwitch = this.locators.policySwitch(policyName);
      const initial = await policySwitch.isChecked();

      for (const checked of [!initial, initial]) {
        await policySwitch.click();
        await expect(
          policySwitch,
          `"${policyName}" should turn ${checked ? "on" : "off"}`
        ).toBeChecked({ checked });
      }
    }
  }

  /** Turns the policies on and saves them together. */
  async enablePoliciesAndSave(policyNames: string[]) {
    await new ProfileForm(this.page).applyAndSave(async () => {
      for (const policyName of policyNames) {
        const policySwitch = this.locators.policySwitch(policyName);
        if (!(await policySwitch.isChecked())) {
          await policySwitch.click();
        }
        await expect(policySwitch).toBeChecked();
      }
    });
  }

  async expectPoliciesOff(policyNames: string[]) {
    for (const policyName of policyNames) {
      await expect(this.locators.policySwitch(policyName)).not.toBeChecked();
    }
  }

  /** Reloads the page and checks the policies are still on. */
  async expectPoliciesOnAfterReload(policyNames: string[]) {
    const loaded = new ProfileForm(this.page).waitForReload();
    await this.page.reload();
    await loaded;
    for (const policyName of policyNames) {
      await expect(
        this.locators.policySwitch(policyName),
        `"${policyName}" should still be on after a reload`
      ).toBeChecked();
    }
  }
}
