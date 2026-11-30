/**
 * Daten-Inventur als einzige Quelle für Datenschutzhinweise und
 * Play-Store-Data-Safety. Jede Zeile entspricht einer Datenart, die die App
 * tatsächlich verarbeitet.
 *
 * `playCategory` benennt die Kategorie aus dem Data-Safety-Formular von Google
 * Play. Ändert sich eine Zeile, müssen beide Stellen angepasst werden — dafür
 * steht sie hier nur einmal.
 */

export type DataInventoryEntry = {
  /** Stabiler Schlüssel, auch für Tests. */
  key: string;
  /** Bezeichnung in den Datenschutzhinweisen. */
  label: string;
  /** Kategorie im Data-Safety-Formular von Google Play. */
  playCategory: string;
  /** Zweck in einfachen Worten. */
  purpose: string;
  /** Wer die Daten außer der betroffenen Person sieht. */
  recipients: string;
  /** Aufbewahrung. */
  retention: string;
  /** Wird die Angabe benötigt oder ist sie freiwillig? */
  optional: boolean;
  /** Wird sie an Dritte weitergegeben (nicht nur an andere Nutzer:innen)? */
  sharedWithThirdParties: boolean;
};

export const DATA_INVENTORY: DataInventoryEntry[] = [
  {
    key: 'account_identity',
    label: 'Name, Anzeigename und E-Mail-Adresse',
    playCategory: 'Personal info → Name, Email address',
    purpose: 'Konto anlegen, anmelden, Kontakt zwischen Beteiligten',
    recipients: 'Betreuungspartner nach Kontaktaufnahme',
    retention: 'bis zur Löschung des Kontos',
    optional: false,
    sharedWithThirdParties: false,
  },
  {
    key: 'contact_phone',
    label: 'Telefonnummer',
    playCategory: 'Personal info → Phone number',
    purpose: 'Absprachen zu einer gebuchten Betreuung',
    recipients: 'Betreuungspartner nach Bestätigung',
    retention: 'bis zur Löschung oder eigenen Entfernung',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'home_address',
    label: 'Postleitzahl, Anschrift und Zuhause-Koordinaten',
    playCategory: 'Personal info → Address; Location → Approximate location',
    purpose: 'Umkreissuche und Übergabeort bei bestätigter Betreuung',
    recipients: 'Öffentlich nur die Postleitzahl; genaue Anschrift nur Beteiligte',
    retention: 'bis zur Löschung des Kontos',
    optional: false,
    sharedWithThirdParties: false,
  },
  {
    key: 'profile_photo',
    label: 'Profilfoto',
    playCategory: 'Photos and videos → Photos',
    purpose: 'Wiedererkennung im Profil und in der Helfersuche',
    recipients: 'Öffentlich abrufbar (öffentlicher Speicher)',
    retention: 'bis zur Löschung oder eigenen Entfernung',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'pet_profiles',
    label: 'Tierprofile inklusive Fotos, Chipnummer und Gesundheitsangaben',
    playCategory: 'Photos and videos → Photos; App activity → Other user-generated content',
    purpose: 'Betreuung planen, Notfallkarte und Tierarztinformationen',
    recipients: 'Betreuungspartner; Notfallkarte zusätzlich über freigegebenen Link',
    retention: 'bis zur Löschung des Tieres oder Kontos',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'messages',
    label: 'Chat-Nachrichten und Medien',
    playCategory: 'Messages → Other in-app messages; Photos and videos → Photos',
    purpose: 'Absprachen und Statusmeldungen innerhalb einer Betreuung',
    recipients: 'Nur die beiden Beteiligten des Chats',
    retention: 'bis zur Löschung des Kontos; Medien mit Ablauf der Aufbewahrung',
    optional: false,
    sharedWithThirdParties: false,
  },
  {
    key: 'live_tracking',
    label: 'Genaue Position während des Live-Trackings',
    playCategory: 'Location → Precise location',
    purpose: 'Live-Karte für die Tierhalter:in und Alarm bei Verlassen der Sicherheitszone',
    recipients: 'Ausschließlich die Tierhalter:in der aktiven Betreuung',
    retention: 'Standortpunkte 30 Tage, Tracking-Sitzungen 12 Monate',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'verification',
    label: 'Ausweis- und Haftpflichtnachweise',
    playCategory: 'Personal info → Other info',
    purpose: 'Prüfung, ob jemand als Helfer:in freigegeben wird',
    recipients: 'Nur Administration',
    retention: '90 Tage nach Abschluss der Prüfung',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'ugc_reports',
    label: 'Gefahren-, Vermisst- und Community-Meldungen',
    playCategory: 'Location → Approximate location; App activity → Other user-generated content',
    purpose: 'Warnungen und Ereignisse in der Nachbarschaft',
    recipients: 'Angemeldete Nutzer:innen in der Umgebung',
    retention: 'Gefahren bis zum Ablauf, Vermisstmeldungen 12 Monate',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'marketplace',
    label: 'Tauschbörsen-Anzeigen und Interessenanfragen',
    playCategory: 'App activity → Other user-generated content',
    purpose: 'Weitergabe oder Tausch von Tierbedarf',
    recipients: 'Angemeldete Nutzer:innen; Kontaktdaten nur über die Anfrage',
    retention: 'bis zur Löschung oder Zurückziehung des Angebots',
    optional: true,
    sharedWithThirdParties: false,
  },
  {
    key: 'device_push',
    label: 'Push-Token, Gerätebezeichnung und App-Version',
    playCategory: 'Device or other IDs',
    purpose: 'Zustellung von Warnungen und Betreuungsnachrichten',
    recipients: 'Expo als Zustelldienst für Push-Nachrichten',
    retention: '180 Tage ohne Aktivität',
    optional: false,
    sharedWithThirdParties: true,
  },
];
