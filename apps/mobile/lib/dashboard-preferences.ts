import {
  defaultDashboardOrder,
  normalizeDashboardHidden,
  normalizeDashboardOrder,
  type DashboardSectionId,
} from './dashboard';
import { createPreferenceStore } from './preference-store';

/**
 * The dashboard layout is a personal preference, so order and visibility are
 * stored per account: a shared device keeps the layout of every person
 * separate. Only section ids are stored — never the dashboard data itself.
 *
 * Native keys live in expo-secure-store, the web build uses localStorage.
 */
const orderStore = createPreferenceStore<DashboardSectionId[]>({
  keyPrefix: 'pfotennetz.dashboard-order.v1',
  normalize: normalizeDashboardOrder,
});

const hiddenStore = createPreferenceStore<DashboardSectionId[]>({
  keyPrefix: 'pfotennetz.dashboard-hidden.v1',
  normalize: normalizeDashboardHidden,
});

export const dashboardOrderStorageKey = orderStore.storageKey;
export const dashboardHiddenStorageKey = hiddenStore.storageKey;

/** The order known for this account, without waiting for storage. */
export function cachedDashboardOrder(userId: string | null | undefined): DashboardSectionId[] {
  return orderStore.cached(userId);
}

/** Reads the stored order of an account, falling back to the default layout. */
export function readDashboardOrder(userId: string): Promise<DashboardSectionId[]> {
  return orderStore.read(userId);
}

/** Stores the order and keeps the cache up to date. */
export function saveDashboardOrder(
  userId: string,
  order: readonly DashboardSectionId[]
): Promise<void> {
  return orderStore.save(userId, [...order]);
}

/** Restores the default layout (order the dashboard always used). */
export function resetDashboardOrder(userId: string): Promise<void> {
  return orderStore.save(userId, [...defaultDashboardOrder]);
}

/** The hidden sections known for this account, without waiting for storage. */
export function cachedDashboardHidden(userId: string | null | undefined): DashboardSectionId[] {
  return hiddenStore.cached(userId);
}

/** Reads the hidden sections of an account; nothing is hidden by default. */
export function readDashboardHidden(userId: string): Promise<DashboardSectionId[]> {
  return hiddenStore.read(userId);
}

/** Stores the hidden sections and keeps the cache up to date. */
export function saveDashboardHidden(
  userId: string,
  hidden: readonly DashboardSectionId[]
): Promise<void> {
  return hiddenStore.save(userId, [...hidden]);
}

/** Shows every section again. */
export function resetDashboardHidden(userId: string): Promise<void> {
  return hiddenStore.save(userId, []);
}
