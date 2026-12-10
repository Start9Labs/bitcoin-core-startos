import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const v_32_1_9 = VersionInfo.of({
  version: '32.1:9',
  releaseNotes: {
    en_US:
      'Stopping Bitcoin no longer waits for a running health check. An empty Connect list in Peer Settings turns off automatic outbound connections. The built-in I2P router now uses i2pd 3.0. When a number setting appears more than once in bitcoin.conf, the configuration actions now show and keep the value Bitcoin uses.',
    es_ES:
      'Detener Bitcoin ya no espera a una comprobación de estado en curso. Una lista vacía en el modo Conectar de los ajustes de pares desactiva las conexiones salientes automáticas. El enrutador I2P integrado ahora usa i2pd 3.0. Cuando un ajuste numérico aparece más de una vez en bitcoin.conf, las acciones de configuración ahora muestran y conservan el valor que usa Bitcoin.',
    de_DE:
      'Das Stoppen von Bitcoin wartet nicht mehr auf eine laufende Zustandsprüfung. Eine leere Liste im Modus Verbinden deaktiviert automatische ausgehende Verbindungen. Der integrierte I2P-Router verwendet jetzt i2pd 3.0. Wenn eine numerische Einstellung mehrfach in bitcoin.conf steht, zeigen und behalten die Konfigurationsaktionen jetzt den Wert, den Bitcoin verwendet.',
    pl_PL:
      'Zatrzymanie Bitcoina nie czeka już na trwającą kontrolę stanu. Pusta lista w trybie Połącz wyłącza automatyczne połączenia wychodzące. Wbudowany router I2P korzysta teraz z i2pd 3.0. Gdy ustawienie liczbowe występuje w bitcoin.conf więcej niż raz, akcje konfiguracji pokazują i zachowują teraz wartość, której używa Bitcoin.',
    fr_FR:
      'L’arrêt de Bitcoin n’attend plus la fin d’un contrôle d’état en cours. Une liste vide en mode Connecter désactive les connexions sortantes automatiques. Le routeur I2P intégré utilise désormais i2pd 3.0. Lorsqu’un réglage numérique apparaît plusieurs fois dans bitcoin.conf, les actions de configuration affichent et conservent désormais la valeur utilisée par Bitcoin.',
  },
  migrations: {
    up: IMPOSSIBLE,
    // The version rolled back to sets its own target if it has the relay.
    down: async ({ effects }) => clearOnionTarget(sdk, effects, onionBinding),
    // Any line's install that has run its own copies of every migration updates here directly.
    other: {
      '=32.1:8': { up: async () => {} },
      '=32.1:7': { up: async () => {} },
      '=32.1:6': { up: async () => {} },
      '=32.1:5': { up: async () => {} },
      '=32.1:4': { up: async () => {} },
      '=32.1:3': { up: async () => {} },
      '=32.1:2': { up: async () => {} },
      '=32.1:1': { up: async () => {} },
      '=32.1:0': { up: async () => {} },
      '^31.1:27': { up: async () => {} },
      '^30.3:25': { up: async () => {} },
      '^29.4:25': { up: async () => {} },
      '^28.4:38': { up: async () => {} },
    },
  },
})
  .satisfies('31.2:5')
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
