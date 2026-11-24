import { describe, expect, it } from 'vitest';
import { compensationGuidelineSuffix, compensationHint } from './compensation';

describe('compensationHint', () => {
  it('explains bilateral payment for euro amounts', () => {
    expect(compensationHint('EUR')).toContain('individuell und bilateral');
    expect(compensationHint('PER_VISIT')).toContain('individuell und bilateral');
  });

  it('explains the guideline value and 5-minute settlement for time hours', () => {
    expect(compensationHint('KIEZ_HOURS')).toContain('Richtwert');
    expect(compensationHint('KIEZ_HOURS')).toContain('5-Minuten-Schritten');
  });
});

describe('compensationGuidelineSuffix', () => {
  it('marks only Nachbarschafts-Stunden as a guideline', () => {
    expect(compensationGuidelineSuffix('KIEZ_HOURS')).toBe(' · Richtwert');
    expect(compensationGuidelineSuffix('EUR')).toBe('');
    expect(compensationGuidelineSuffix('PER_VISIT')).toBe('');
  });
});
