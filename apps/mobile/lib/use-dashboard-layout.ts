import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  canHideMoreDashboardSections,
  defaultDashboardOrder,
  moveDashboardSection,
  normalizeDashboardHidden,
  normalizeDashboardOrder,
  toggleDashboardSectionHidden,
  visibleDashboardSections,
  type DashboardSectionId,
} from './dashboard';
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

export interface DashboardLayoutController {
  /** Every section in the user's arrangement, including hidden ones. */
  order: DashboardSectionId[];
  /** Sections the user hid from the dashboard. */
  hidden: DashboardSectionId[];
  /** The sections actually rendered, in the user's arrangement. */
  visible: DashboardSectionId[];
  /** Moves a section and persists the new order for the signed-in account. */
  move: (from: number, to: number) => void;
  /** Restores the default order and persists it. */
  resetOrder: () => void;
  /** Shows or hides one section and persists the change. */
  toggleHidden: (id: DashboardSectionId) => void;
  /** Shows every section again. */
  showAll: () => void;
  /** True when the order differs from the default layout. */
  isCustomOrder: boolean;
  /** True when at least one section is hidden. */
  hasHiddenSections: boolean;
  /** False while only one section is visible: it must stay visible. */
  canHideMore: boolean;
}

function hasUser(userId: string | null | undefined): userId is string {
  return userId !== null && userId !== undefined && userId.length > 0;
}

function sameIds(a: readonly DashboardSectionId[], b: readonly DashboardSectionId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Keeps the dashboard layout (order and visibility) in sync with the stored
 * preferences of the signed-in account. Cached values are used for the first
 * render so switching tabs does not flash the default layout.
 */
export function useDashboardLayout(userId: string | null | undefined): DashboardLayoutController {
  const [order, setOrder] = useState<DashboardSectionId[]>(() => cachedDashboardOrder(userId));
  const [hidden, setHidden] = useState<DashboardSectionId[]>(() => cachedDashboardHidden(userId));

  useEffect(() => {
    let active = true;
    setOrder(cachedDashboardOrder(userId));
    setHidden(cachedDashboardHidden(userId));
    if (!hasUser(userId)) {
      return () => {
        active = false;
      };
    }
    void Promise.all([readDashboardOrder(userId), readDashboardHidden(userId)]).then(
      ([storedOrder, storedHidden]) => {
        if (!active) return;
        setOrder(storedOrder);
        setHidden(storedHidden);
      }
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const move = useCallback(
    (from: number, to: number) => {
      setOrder((current) => {
        const next = moveDashboardSection(current, from, to);
        if (sameIds(next, current)) return current;
        if (hasUser(userId)) void saveDashboardOrder(userId, next);
        return next;
      });
    },
    [userId]
  );

  const resetOrder = useCallback(() => {
    setOrder([...defaultDashboardOrder]);
    if (hasUser(userId)) void resetDashboardOrder(userId);
  }, [userId]);

  const toggleHidden = useCallback(
    (id: DashboardSectionId) => {
      setHidden((current) => {
        const next = toggleDashboardSectionHidden(current, id);
        if (sameIds(next, current)) return current;
        if (hasUser(userId)) void saveDashboardHidden(userId, next);
        return next;
      });
    },
    [userId]
  );

  const showAll = useCallback(() => {
    setHidden((current) => {
      if (current.length === 0) return current;
      if (hasUser(userId)) void resetDashboardHidden(userId);
      return [];
    });
  }, [userId]);

  const visible = useMemo(() => visibleDashboardSections(order, hidden), [hidden, order]);
  const isCustomOrder = useMemo(
    () => !sameIds(normalizeDashboardOrder(order), defaultDashboardOrder),
    [order]
  );
  const hasHiddenSections = useMemo(() => normalizeDashboardHidden(hidden).length > 0, [hidden]);
  const canHideMore = useMemo(() => canHideMoreDashboardSections(hidden), [hidden]);

  return {
    order,
    hidden,
    visible,
    move,
    resetOrder,
    toggleHidden,
    showAll,
    isCustomOrder,
    hasHiddenSections,
    canHideMore,
  };
}
