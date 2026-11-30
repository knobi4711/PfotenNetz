import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Unterer Sicherheitsabstand für Leisten, die bündig am Bildschirmrand liegen
 * (z. B. die Eingabezeile im Chat).
 *
 * Ab Android 15 zeichnet das System die App randlos (Edge-to-Edge). Die
 * Navigationsleiste bzw. die Gestenleiste liegt dann über dem App-Inhalt und
 * verdeckt Mikrofon- und Senden-Button. Deshalb muss der Inset unten
 * reserviert werden.
 *
 * Sobald die Tastatur offen ist, schiebt `KeyboardAvoidingView` die Leiste
 * bereits über die Systemleiste. Dann darf der Inset nicht zusätzlich addiert
 * werden, sonst entsteht ein doppelter Leerraum über der Tastatur.
 */
export function useBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return keyboardVisible ? 0 : bottom;
}
