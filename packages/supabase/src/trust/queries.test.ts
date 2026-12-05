import { describe, expect, it } from 'vitest';
import { VERIFIED_VIA_LABELS, verifiedViaLabel, vouchErrorMessage } from './queries';

describe('verifiedViaLabel', () => {
  it('reports unverified profiles honestly', () => {
    expect(verifiedViaLabel('basic', null)).toEqual({
      label: 'Nicht verifiziert',
      longLabel: 'Identität nicht geprüft',
      verified: false,
    });
  });

  it('ignores a verified_via value without silver trust', () => {
    expect(verifiedViaLabel('basic', 'community').verified).toBe(false);
  });

  it('distinguishes identity from community verification', () => {
    expect(verifiedViaLabel('silver', 'identity')).toEqual({
      label: 'Verifiziert',
      longLabel: 'Identität geprüft',
      verified: true,
    });
    expect(verifiedViaLabel('silver', 'community')).toEqual({
      label: 'Community-bestätigt',
      longLabel: 'Von der Community bestätigt',
      verified: true,
    });
  });
});

describe('VERIFIED_VIA_LABELS', () => {
  it('covers both verification sources', () => {
    expect(Object.keys(VERIFIED_VIA_LABELS).sort()).toEqual(['community', 'identity']);
  });
});

describe('vouchErrorMessage', () => {
  it('explains a missing server migration', () => {
    expect(
      vouchErrorMessage(new Error('Could not find the function in the schema cache'))
    ).toContain('Remote-Migrationen');
  });

  it('passes server rules through unchanged', () => {
    expect(vouchErrorMessage(new Error('Zwischen zwei Bürgschaften müssen 30 Tage liegen.'))).toBe(
      'Zwischen zwei Bürgschaften müssen 30 Tage liegen.'
    );
  });
});
