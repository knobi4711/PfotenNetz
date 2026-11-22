import { describe, expect, it } from 'vitest';
import { GENERIC_PET_HOME_LABEL, petHomeLabel } from './petHome';

describe('petHomeLabel', () => {
  it('falls back to the generic label without pets', () => {
    expect(petHomeLabel([])).toBe(GENERIC_PET_HOME_LABEL);
  });

  it('uses the name of a single pet', () => {
    expect(petHomeLabel([{ name: 'Bello' }])).toBe('Zuhause von Bello');
  });

  it('joins two pets', () => {
    expect(petHomeLabel([{ name: 'Bello' }, { name: 'Luna' }])).toBe('Zuhause von Bello und Luna');
  });

  it('lists up to three pets', () => {
    expect(petHomeLabel([{ name: 'Bello' }, { name: 'Luna' }, { name: 'Mimi' }])).toBe(
      'Zuhause von Bello, Luna und Mimi'
    );
  });

  it('falls back to the generic label from four pets on', () => {
    expect(
      petHomeLabel([{ name: 'Bello' }, { name: 'Luna' }, { name: 'Mimi' }, { name: 'Rocky' }])
    ).toBe(GENERIC_PET_HOME_LABEL);
  });

  it('ignores inactive and deceased pets', () => {
    expect(
      petHomeLabel([
        { name: 'Bello', is_active: true },
        { name: 'Luna', is_active: false },
        { name: 'Mimi', is_deceased: true },
      ])
    ).toBe('Zuhause von Bello');
  });

  it('counts only active pets when deciding on the generic label', () => {
    expect(
      petHomeLabel([
        { name: 'Bello' },
        { name: 'Luna' },
        { name: 'Mimi' },
        { name: 'Rocky', is_active: false },
      ])
    ).toBe('Zuhause von Bello, Luna und Mimi');
  });

  it('ignores blank names and trims the rest', () => {
    expect(petHomeLabel([{ name: '   ' }, { name: ' Luna ' }])).toBe('Zuhause von Luna');
  });
});
