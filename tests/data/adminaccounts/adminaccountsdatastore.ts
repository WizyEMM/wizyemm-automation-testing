/**
 * Admin Accounts data store
 * Keeps the admin created by createSuperAdmin so the next tests in adminaccounts.spec.ts
 * (existing email, update, delete) and the failure cleanup use the same account.
 * Lives for one worker: tests in a file run in order on one worker (fullyParallel: false).
 */
import type { AdminUser } from "../../pages/adminaccounts/adminaccounts.page";

let createdAdmin: AdminUser | null = null;

export function setCreatedAdmin(admin: AdminUser): void {
  createdAdmin = { ...admin };
  console.log(`✓ Stored admin: ${admin.email}`);
}

/** Returns the stored admin; fails clearly if an earlier step didn't create one. */
export function getCreatedAdmin(): AdminUser {
  if (!createdAdmin) {
    throw new Error("No admin stored. Did the create step run and pass?");
  }
  return { ...createdAdmin };
}

export function hasCreatedAdmin(): boolean {
  return createdAdmin !== null;
}

export function updateCreatedAdminName(firstName: string, lastName: string): void {
  if (createdAdmin) createdAdmin = { ...createdAdmin, firstName, lastName };
}

export function clearCreatedAdmin(): void {
  createdAdmin = null;
}
