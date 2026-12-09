import { Page, expect } from "@playwright/test";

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
    const wasOn = (await switchLocator.getAttribute("aria-checked")) === "true";
    await switchLocator.click();
    await expect(switchLocator).toHaveAttribute("aria-checked", String(!wasOn));

    const saved = this.page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/") &&
        (resp.status() === 200 || resp.status() === 204) &&
        (resp.request().method() === "PATCH" ||
          resp.request().method() === "PUT")
    );
    await this.page.getByRole("button", { name: "Save" }).click();
    await saved;
  }

  async navigateToPersonalPolicies() {
    await this.page.getByRole("tab", { name: "Personal Policies" }).click();
  }
}
