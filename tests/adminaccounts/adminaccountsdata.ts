export const adminAccountsData = {
  navigation: {
    adminAccountsLink: "Admin Accounts",
    profileManagementLink: "Profile Management",
    fleetManagementLink: "Fleet Management",
    androidDeviceListLink: "Android Device List",
    configurationLink: "Configuration",
    wifiNetworksLink: "Wi-Fi Networks",
  },

  labels: {
    wifiLabel: "Automation Wifi",
  },

  sortColumns: {
    name: "Name",
    email: "Email",
  },

  pagination: {
    defaultPageSize: 10,
    pageSizeOptions: [10, 20, 30, 40],
  },

  columns: {
    settingsButton: "control",
    displayHeading: "Columns to display",
    defaults: ["Name", "Email", "Role", "Last Login"],
    toHide: ["Role", "Last Login"],
    savedMessage: "Table settings updated",
    /** Firestore field holding this table's columns (in the settings write). */
    settingsField: "tableAdministratorsColumns",
  },

  contactUs: {
    bannerText: "To activate multi-factor authentication (MFA) for your account",
    linkName: "contact us",
    supportUrl: /wizyemm\.com\/contact/,
    supportHeading: "Contact WizyEMM",
    messageFormHeading: "Send us a message",
  },

  roleFilters: [
    "Super Administrator",
    "Administrator",
    "Manager",
    "Supervisor",
    "Regional Administrator",
    "Extended Regional Administrator",
    "Local Administrator",
    "User",
    "Integrator",
    "Extended Integrator",
    "Service Center",
    "Extended Service Center",
  ],

  /** Test admins get a random name and a unique "+" alias of this inbox (see buildAdminUser). */
  testEmail: {
    prefix: "automationaccount+",
    domain: "@wizyemmdev.com",
  },

  users: {
    superAdmin: {
      password: "PLaywright123!",
      role: "Super Administrator",
    },

    regionalAdmin: {
      password: "PLaywright123!",
      role: "REGIONAL_ADMINISTRATOR",
      label: "Automation Label",
      profileLabel: "Test Profile Label",
    },
  },

  messages: {
    duplicateEmail: "User already exists",
    removeConfirm: "Are you sure you want to remove 1 administrator?",
  },

  dialogs: {
    create: "New Administrator",
    update: "Update Administrator",
  },
} as const;

export type UserType = keyof typeof adminAccountsData.users;
export type RoleFilter = (typeof adminAccountsData.roleFilters)[number];
