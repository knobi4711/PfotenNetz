import { describe, expect, it } from 'vitest';
import {
  formatTimebankBilledDuration,
  timebankBilledMinutes,
  timebankTransactionDescription,
} from './timebank';

describe('timebankTransactionDescription', () => {
  it('prefers the readable booking number from metadata', () => {
    expect(
      timebankTransactionDescription({
        type: 'spent',
        reference_type: 'booking_spent',
        description: 'Kiez-Hours spent for booking BK-1',
        metadata: { booking_id: 'uuid', booking_number: 'BK-1' },
      })
    ).toBe('Nachbarschafts-Stunden für Betreuung BK-1 ausgegeben');
    expect(
      timebankTransactionDescription({
        type: 'earned',
        reference_type: 'booking_earned',
        description: 'Kiez-Hours earned for booking BK-1',
        metadata: { booking_number: 'BK-2' },
      })
    ).toBe('Nachbarschafts-Stunden für Betreuung BK-2 erhalten');
  });

  it('translates the stored English description without metadata', () => {
    expect(
      timebankTransactionDescription({
        type: 'spent',
        reference_type: 'booking_spent',
        description: 'Kiez-Hours spent for booking BK-20260921-TB01',
      })
    ).toBe('Nachbarschafts-Stunden für Betreuung BK-20260921-TB01 ausgegeben');
    expect(
      timebankTransactionDescription({
        type: 'earned',
        reference_type: 'booking_earned',
        description: 'Kiez-Hours earned for booking BK-20260921-TB01',
      })
    ).toBe('Nachbarschafts-Stunden für Betreuung BK-20260921-TB01 erhalten');
  });

  it('keeps unknown descriptions unchanged', () => {
    expect(
      timebankTransactionDescription({
        type: 'adjustment',
        reference_type: null,
        description: 'Kulanzgutschrift',
      })
    ).toBe('Kulanzgutschrift');
  });
});

describe('timebankBilledMinutes', () => {
  it('maps ledger hours back onto the five-minute grid', () => {
    expect(timebankBilledMinutes(0.08)).toBe(5);
    expect(timebankBilledMinutes(0.42)).toBe(25);
    expect(timebankBilledMinutes(1.42)).toBe(85);
    expect(timebankBilledMinutes(2)).toBe(120);
    expect(timebankBilledMinutes(0)).toBe(0);
  });

  it('signs do not matter for the billed duration', () => {
    expect(timebankBilledMinutes(-0.25)).toBe(15);
  });
});

describe('formatTimebankBilledDuration', () => {
  it('shows the billed duration in hours and minutes', () => {
    expect(formatTimebankBilledDuration(0.08)).toBe('5 min');
    expect(formatTimebankBilledDuration(1.42)).toBe('1h 25min');
    expect(formatTimebankBilledDuration(0)).toBe('0 min');
  });
});
