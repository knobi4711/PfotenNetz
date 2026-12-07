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
  updatedAt: '7. Dezember 2026',
} as const;

/**
 * Fassung der Rechtstexte, die bei der Registrierung akzeptiert wird. Muss
 * beim nächsten inhaltlichen Einschnitt in AGB oder Datenschutz erhöht werden,
 * damit Einwilligungen einer Fassung zugeordnet werden können.
 */
export const LEGAL_VERSION = '2026-12-07';

export const CONSENT_KINDS = [
  'age_confirmation',
  'terms',
  'privacy',
  'background_location',
  'push_hazard_alerts',
  'push_other',
  'identity_selfie',
] as const;

export type ConsentKind = (typeof CONSENT_KINDS)[number];

export const CONSENT_KIND_LABELS: Record<ConsentKind, string> = {
  age_confirmation: 'Mindestalter 18 Jahre',
  terms: 'Nutzungsbedingungen',
  privacy: 'Datenschutzhinweise',
  background_location: 'Standort im Hintergrund',
  push_hazard_alerts: 'Gefahren- und Vermisst-Warnungen',
  push_other: 'Sonstige Benachrichtigungen',
  identity_selfie: 'Identitätsprüfung per Selfie mit Ausweis',
};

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
