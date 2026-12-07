import { describe, expect, it } from 'vitest';
import {
  IDENTITY_CHECK_GRACE_DAYS,
  identityCheckStillNeeded,
  identityCheckWindowOpen,
} from './queries';

const NOW = new Date('2026-12-07T12:00:00Z');

describe('identityCheckWindowOpen', () => {
  it('erlaubt die Prüfung während der laufenden Betreuung', () => {
    expect(identityCheckWindowOpen({ status: 'confirmed' }, NOW)).toBe(true);
    expect(identityCheckWindowOpen({ status: 'in_progress' }, NOW)).toBe(true);
  });

  it('erlaubt die Nachprüfung nach dem Abschluss innerhalb der Frist', () => {
    expect(
      identityCheckWindowOpen({ status: 'completed', updated_at: '2026-12-01T08:00:00Z' }, NOW)
    ).toBe(true);
  });

  it('sperrt die Nachprüfung, wenn die Frist abgelaufen ist', () => {
    expect(
      identityCheckWindowOpen({ status: 'completed', updated_at: '2026-10-01T08:00:00Z' }, NOW)
    ).toBe(false);
    expect(
      identityCheckWindowOpen({ status: 'cancelled', cancelled_at: '2026-10-01T08:00:00Z' }, NOW)
    ).toBe(false);
  });

  it(`rechnet die Frist mit ${IDENTITY_CHECK_GRACE_DAYS} Tagen`, () => {
    expect(
      identityCheckWindowOpen({ status: 'completed', updated_at: '2026-11-07T12:00:01Z' }, NOW)
    ).toBe(true);
    expect(
      identityCheckWindowOpen({ status: 'completed', updated_at: '2026-11-07T11:59:59Z' }, NOW)
    ).toBe(false);
  });

  it('nimmt das Abschlussdatum vor einem späteren Update', () => {
    expect(
      identityCheckWindowOpen(
        {
          status: 'completed',
          closed_at: '2026-10-01T08:00:00Z',
          updated_at: '2026-12-06T08:00:00Z',
        },
        NOW
      )
    ).toBe(false);
  });

  it('lässt offene Anfragen ohne Helfer keine Prüfung zu', () => {
    expect(identityCheckWindowOpen({ status: 'requested' }, NOW)).toBe(false);
    expect(identityCheckWindowOpen({ status: 'awaiting_seeker' }, NOW)).toBe(false);
  });
});

describe('identityCheckStillNeeded', () => {
  it('nur ohne Live-Bestätigung', () => {
    expect(identityCheckStillNeeded('identity_selfie')).toBe(true);
    expect(identityCheckStillNeeded(null)).toBe(true);
    expect(identityCheckStillNeeded('identity_live')).toBe(false);
  });
});
