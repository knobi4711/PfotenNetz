import { beforeEach, describe, expect, it, vi } from 'vitest';

const secureStore = vi.hoisted(() => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
}));

vi.mock('expo-secure-store', () => secureStore);

import { dashboardSectionIds, defaultDashboardOrder } from './dashboard';
import {
  cachedDashboardHidden,
  cachedDashboardOrder,
  readDashboardHidden,
  readDashboardOrder,
  resetDashboardHidden,
  resetDashboardOrder,
  saveDashboardHidden,
  saveDashboardOrder,
} from './dashboard-preferences';

const orderKey = (userId: string) => `pfotennetz.dashboard-order.v1.${userId}`;
const hiddenKey = (userId: string) => `pfotennetz.dashboard-hidden.v1.${userId}`;

let userId = '';

describe('dashboard layout storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The store caches values per account, so every test uses a fresh one.
    userId = `user-${Math.random().toString(36).slice(2)}`;
  });

  it('returns the default order when nothing is stored', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce(null);
    await expect(readDashboardOrder(userId)).resolves.toEqual([...defaultDashboardOrder]);
    expect(secureStore.getItemAsync).toHaveBeenCalledWith(orderKey(userId));
  });

  it('persists the order per account and serves it from the cache', async () => {
    const order = [...defaultDashboardOrder].reverse();
    await saveDashboardOrder(userId, order);

    expect(secureStore.setItemAsync).toHaveBeenCalledWith(orderKey(userId), JSON.stringify(order));
    await expect(readDashboardOrder(userId)).resolves.toEqual(order);
    expect(cachedDashboardOrder(userId)).toEqual(order);
  });

  it('repairs stored data with unknown or missing sections', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce(JSON.stringify(['requests', 'old-section']));
    const order = await readDashboardOrder(userId);
    expect(order[0]).toBe('requests');
    expect(order).toHaveLength(defaultDashboardOrder.length);
  });

  it('falls back to the default order for corrupt storage', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce('not json');
    await expect(readDashboardOrder(userId)).resolves.toEqual([...defaultDashboardOrder]);
  });

  it('restores the default order', async () => {
    await saveDashboardOrder(userId, [...defaultDashboardOrder].reverse());
    await resetDashboardOrder(userId);

    expect(secureStore.setItemAsync).toHaveBeenLastCalledWith(
      orderKey(userId),
      JSON.stringify([...defaultDashboardOrder])
    );
    expect(cachedDashboardOrder(userId)).toEqual([...defaultDashboardOrder]);
  });

  it('shows every section by default', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce(null);
    await expect(readDashboardHidden(userId)).resolves.toEqual([]);
    expect(secureStore.getItemAsync).toHaveBeenCalledWith(hiddenKey(userId));
    expect(cachedDashboardHidden(userId)).toEqual([]);
  });

  it('persists hidden sections independently of the order', async () => {
    await saveDashboardHidden(userId, ['requests', 'weather']);
    await saveDashboardOrder(userId, [...defaultDashboardOrder].reverse());

    expect(secureStore.setItemAsync).toHaveBeenCalledWith(
      hiddenKey(userId),
      JSON.stringify(['weather', 'requests'])
    );
    await expect(readDashboardHidden(userId)).resolves.toEqual(['weather', 'requests']);
    expect(cachedDashboardOrder(userId)).toEqual([...defaultDashboardOrder].reverse());
  });

  it('drops unknown hidden sections from older app versions', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce(JSON.stringify(['gone', 'requests', 7]));
    await expect(readDashboardHidden(userId)).resolves.toEqual(['requests']);
  });

  it('falls back to no hidden sections for corrupt storage', async () => {
    secureStore.getItemAsync.mockResolvedValueOnce('{');
    await expect(readDashboardHidden(userId)).resolves.toEqual([]);
  });

  it('shows every section again on reset', async () => {
    await saveDashboardHidden(userId, ['members']);
    await resetDashboardHidden(userId);

    expect(secureStore.setItemAsync).toHaveBeenLastCalledWith(hiddenKey(userId), '[]');
    expect(cachedDashboardHidden(userId)).toEqual([]);
  });

  it('ignores storage errors without crashing', async () => {
    secureStore.getItemAsync.mockRejectedValueOnce(new Error('unavailable'));
    await expect(readDashboardOrder(userId)).resolves.toEqual([...defaultDashboardOrder]);
    secureStore.getItemAsync.mockRejectedValueOnce(new Error('unavailable'));
    await expect(readDashboardHidden(userId)).resolves.toEqual([]);
  });

  it('never hands out the cached array itself', async () => {
    await saveDashboardOrder(userId, [...defaultDashboardOrder]);
    const first = cachedDashboardOrder(userId);
    first.reverse();
    expect(cachedDashboardOrder(userId)).toEqual([...defaultDashboardOrder]);
    expect(dashboardSectionIds).toHaveLength(first.length);
  });
});
