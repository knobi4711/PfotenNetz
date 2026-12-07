import { describe, expect, it } from 'vitest';
import { acceptedDocumentVersion, needsLegalReacceptance } from './hooks';

const CURRENT = '2026-12-07';

function consent(kind: string, documentVersion: string, revokedAt: string | null = null) {
  return {
    id: `${kind}-${documentVersion}`,
    user_id: 'u1',
    kind,
    document_version: documentVersion,
    source: 'web',
    granted_at: '2026-11-30T00:00:00Z',
    revoked_at: revokedAt,
  } as never;
}

describe('needsLegalReacceptance', () => {
  it('asks when an older legal version was accepted', () => {
    expect(
      needsLegalReacceptance(
        [consent('terms', '2026-11-30'), consent('privacy', '2026-11-30')],
        CURRENT
      )
    ).toBe(true);
  });

  it('is silent once the current version is accepted', () => {
    expect(
      needsLegalReacceptance(
        [consent('terms', CURRENT), consent('privacy', CURRENT)],
        CURRENT
      )
    ).toBe(false);
  });

  it('ignores revoked consents', () => {
    expect(
      needsLegalReacceptance(
        [
          consent('terms', CURRENT, '2026-12-07T00:00:00Z'),
          consent('privacy', CURRENT),
        ],
        CURRENT
      )
    ).toBe(true);
  });

  it('does not nag while consents are still loading or absent', () => {
    expect(needsLegalReacceptance(undefined, CURRENT)).toBe(false);
    expect(needsLegalReacceptance([], CURRENT)).toBe(true);
  });
});

describe('acceptedDocumentVersion', () => {
  it('returns only the active version of a kind', () => {
    const list = [
      consent('terms', '2026-11-30', '2026-12-07T00:00:00Z'),
      consent('terms', CURRENT),
    ];
    expect(acceptedDocumentVersion(list, 'terms')).toBe(CURRENT);
  });
});
