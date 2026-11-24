/** Mirrors the `currency` enum of a booking request. */
export type CompensationCurrency = 'EUR' | 'PER_VISIT' | 'KIEZ_HOURS';

/**
 * User-facing explanation shown next to the compensation selection.
 *
 * Money (EUR / per visit) is never handled by the app, so both sides have to
 * agree on the payment on their own. Nachbarschafts-Stunden are settled by the
 * app after the care ends, based on the actual tracked duration rounded to
 * five minutes – the number entered in the request is only a guideline.
 */
export const EURO_COMPENSATION_HINT =
  'Die Bezahlung in Euro klärst du individuell und bilateral direkt mit deinem Gegenüber. Die App führt keine Zahlung aus.';

export const TIME_COMPENSATION_HINT =
  'Der eingetragene Wert ist nur ein Richtwert. Abgerechnet wird nach dem Ende der Betreuung automatisch durch die App – in 5-Minuten-Schritten.';

/** Prefix for list rows where the entered value is only an estimate. */
export const TIME_COMPENSATION_GUIDELINE_SUFFIX = ' · Richtwert';

export function compensationHint(currency: CompensationCurrency): string {
  return currency === 'KIEZ_HOURS' ? TIME_COMPENSATION_HINT : EURO_COMPENSATION_HINT;
}

/** Short marker for compact rows: adds `· Richtwert` for Nachbarschafts-Stunden. */
export function compensationGuidelineSuffix(currency: CompensationCurrency): string {
  return currency === 'KIEZ_HOURS' ? TIME_COMPENSATION_GUIDELINE_SUFFIX : '';
}
