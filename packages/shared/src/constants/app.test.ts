import { describe, expect, it } from 'vitest';
import { BOOKING_TYPES, bookingTypeHasSafetyZone, SAFETY_ZONE_BOOKING_TYPES } from './app';

describe('booking type helpers', () => {
  it('offers the safety zone only for walks and rides', () => {
    expect(SAFETY_ZONE_BOOKING_TYPES).toEqual(['walk', 'ride']);
    for (const type of BOOKING_TYPES) {
      expect(bookingTypeHasSafetyZone(type)).toBe(type === 'walk' || type === 'ride');
    }
  });
});
