/* eslint-disable @typescript-eslint/no-require-imports */
// Expo lädt Config-Plugins per require; das Paket liegt ohne "type": "module" vor.
const { withAndroidStyles } = require('expo/config-plugins');

// Ab Android 15 gilt Edge-to-Edge verbindlich. Die Theme-Parameter
// `android:statusBarColor` und `android:navigationBarColor` sind dort
// deprecated, wirkungslos und werden von Google Play im Release-Dashboard als
// "nicht mehr unterstützte Parameter für die randlose Anzeige" gemeldet.
// React Native setzt die transparenten Systemleisten bei
// `edgeToEdgeEnabled=true` selbst, deshalb können die Einträge entfallen.
const DEPRECATED_ITEMS = ['android:statusBarColor', 'android:navigationBarColor'];

module.exports = function withEdgeToEdgeTheme(config) {
  return withAndroidStyles(config, (mod) => {
    const styles = mod.modResults.resources.style;
    if (!Array.isArray(styles)) {
      return mod;
    }

    for (const style of styles) {
      if (!Array.isArray(style.item)) {
        continue;
      }
      style.item = style.item.filter((item) => !DEPRECATED_ITEMS.includes(item?.$?.name));
    }

    return mod;
  });
};
