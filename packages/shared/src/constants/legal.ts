/**
 * Betreiberangaben nach § 5 DDG und Angaben zur verantwortlichen Stelle nach
 * Art. 13 DSGVO. Eine einzige Quelle für Web-Impressum, Datenschutz,
 * Kinderschutz, Mobile-Rechtshinweise und Store-Deklaration, damit die Angaben
 * nicht auseinanderlaufen.
 */
export const LEGAL_ENTITY = {
  brand: 'PfotenNetz',
  operatorName: 'Hagen Knoblauch',
  street: 'Richard-Wagner-Str. 38',
  postalCode: '06258',
  city: 'Schkopau',
  country: 'Deutschland',
  email: 'hallo@pfotennetz.app',
  website: 'pfotennetz.app',
  websiteUrl: 'https://pfotennetz.app',
  updatedAt: '30. November 2026',
} as const;

export function legalEntityAddressLine(): string {
  return `${LEGAL_ENTITY.street}, ${LEGAL_ENTITY.postalCode} ${LEGAL_ENTITY.city}`;
}

export function legalEntityContactLine(): string {
  return `${LEGAL_ENTITY.operatorName}, ${legalEntityAddressLine()}`;
}

/** Web-Pfad des Impressums; Grundlage für Links aus Web, Mobile und Store. */
export const IMPRINT_PATH = '/impressum';

export function imprintUrl(): string {
  return `${LEGAL_ENTITY.websiteUrl}${IMPRINT_PATH}`;
}

/**
 * Klarstellung zur Rolle der Plattform. Sie steht im Impressum und in den
 * Rechtshinweisen, weil sie im Streitfall die entscheidende Aussage ist.
 */
export const PLATFORM_BROKER_NOTICE =
  'PfotenNetz vermittelt Kontakte zwischen Tierhalter:innen und Helfer:innen. ' +
  'Die Plattform ist nicht Vertragspartei einer Betreuung, führt keine Zahlungen aus ' +
  'und übernimmt keine Betreuung oder Beaufsichtigung von Tieren.';
