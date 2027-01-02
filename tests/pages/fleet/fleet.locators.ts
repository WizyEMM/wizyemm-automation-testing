import { Page } from "@playwright/test";

/** Locators for the Fleet Management, Fleet Tracking and Wi-Fi Networks pages. */
export const fleetLocators = (page: Page) => {
  const newLabelDialog = page.getByRole("dialog", { name: "New Label" });
  const manageLabelsDialog = page.getByRole("dialog", { name: "Manage Labels" });
  const sideMenuDialog = page.getByRole("dialog");

  return {
    // Toolbar and confirm buttons shared across the fleet pages
    refreshButton: page.getByRole("button", { name: "Refresh" }),
    filterButton: page.getByRole("button", { name: "filter" }),
    controlButton: page.getByRole("button", { name: "control" }),
    okButton: page.getByRole("button", { name: "OK" }),
    resetButton: page.getByRole("button", { name: "Reset" }),
    applyButton: page.getByRole("button", { name: "Apply" }),
    createButton: page.getByRole("button", { name: "Create" }),
    removeButton: page.getByRole("button", { name: "Remove" }),

    // Tables: sorting and column filters
    sortColumn: (columnName: string) =>
      page.locator("#app").getByText(columnName, { exact: true }),
    columnFilterButton: (columnName: string) =>
      page.getByRole("columnheader", { name: columnName }).getByRole("button"),
    filterMenuCheckbox: (filterName: string) =>
      page.getByRole("menuitem", { name: filterName }).getByLabel(""),
    rowWithText: (text: string) => page.getByRole("row").filter({ hasText: text }),

    // Geolocation
    // TODO: replace the Ant Design class locators with role/text locators
    smartLabelSelect: page.locator(".ant-select-show-search"),
    smartLabelSearchInput: page.locator(
      ".ant-select-show-search input.ant-select-selection-search-input"
    ),
    smartLabelOption: (labelText: string) =>
      page.locator(".ant-select-item").filter({ hasText: labelText }),
    searchLocationInput: page.getByRole("textbox", { name: "Search location" }),
    sideMenuToggle: page.getByRole("button", { name: "menu-unfold" }),
    sideMenuDialog,
    sideMenuLabelSelect: sideMenuDialog.getByRole("combobox"),
    // TODO: replace the input type/class locator with a role locator
    sideMenuLabelSearchInput: sideMenuDialog.locator(
      "input[type='search'], input.ant-select-selection-search-input"
    ),

    // Wi-Fi Networks
    // Stable ids, no accessible name on these inputs
    wifiNameInput: page.locator("#name"),
    wifiSearchInput: page.locator("#tableWifiNetworksColumns-search-input"),

    // Device labels (Android Device List > Manage Labels)
    manageLabelsButton: page.getByRole("button", { name: "Manage Labels" }),
    editDeleteLabelsButton: page.getByRole("button", { name: "Edit/Delete" }),
    newLabel: {
      dialog: newLabelDialog,
      nameInput: newLabelDialog.getByRole("textbox", { name: "Name" }),
      color: (colorName: string) => newLabelDialog.getByText(colorName, { exact: true }),
      wifiSelect: newLabelDialog.getByRole("combobox"),
      // Options render outside the dialog and show as "name (ssid)"
      wifiOption: (wifiName: string) =>
        page.getByText(`${wifiName} (${wifiName})`, { exact: true }),
      selectedWifi: (wifiName: string) => newLabelDialog.getByTitle(`${wifiName} (${wifiName})`),
      okButton: newLabelDialog.getByRole("button", { name: "OK" }),
    },
    manageLabels: {
      dialog: manageLabelsDialog,
      searchInput: manageLabelsDialog.getByRole("textbox").first(),
      rowWithText: (text: string) => manageLabelsDialog.getByRole("row").filter({ hasText: text }),
      removeButton: manageLabelsDialog.getByRole("button", { name: "Remove" }),
      closeButton: manageLabelsDialog.getByRole("button", { name: "Close" }).last(),
    },
  };
};
