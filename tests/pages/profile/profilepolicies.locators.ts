import { Page } from "@playwright/test";

/** Locators for the Policies tab of an open profile. */
export const profilePoliciesLocators = (page: Page) => {
  const main = page.getByRole("main");
  const policyItems = main.getByRole("listitem");

  return {
    // Search
    searchInput: page.getByRole("textbox", { name: "Search Policy" }),
    // Shown only while the search box has text
    clearSearchButton: main.getByRole("button", { name: "close-circle" }),
    noPoliciesMessage: main.getByText("No policies found", { exact: true }),

    // Policies list, grouped in sections such as "Global Settings"
    sectionTitle: (title: string) => main.getByText(title, { exact: true }),
    policyNames: policyItems.getByRole("heading"),
    // On/off policies only; dropdowns, number and text fields have no switch
    switchPolicyNames: policyItems
      .filter({ has: page.getByRole("switch") })
      .getByRole("heading"),
    policySwitch: (policyName: string) =>
      policyItems
        .filter({ has: page.getByRole("heading", { name: policyName, exact: true }) })
        .getByRole("switch"),
  };
};
