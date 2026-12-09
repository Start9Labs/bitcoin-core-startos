import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:8',
  releaseNotes: {
    en_US:
      'Rebuilt with StartOS SDK 5.0, which requires StartOS 0.4.3 or newer. Stopping Bitcoin no longer waits on a health check that is still running, and its peer, ZMQ and local RPC ports are forwarded over TCP only. The built-in I2P router is updated to i2pd 3.0.',
    es_ES:
      'Reconstruido con el SDK 5.0 de StartOS, que requiere StartOS 0.4.3 o posterior. Detener Bitcoin ya no espera a una comprobación de estado en curso, y sus puertos de pares, ZMQ y RPC local se reenvían solo por TCP. El enrutador I2P integrado se actualiza a i2pd 3.0.',
    de_DE:
      'Mit StartOS SDK 5.0 neu gebaut, das StartOS 0.4.3 oder neuer erfordert. Das Stoppen von Bitcoin wartet nicht mehr auf eine laufende Zustandsprüfung, und seine Peer-, ZMQ- und lokalen RPC-Ports werden nur noch über TCP weitergeleitet. Der eingebaute I2P-Router wird auf i2pd 3.0 aktualisiert.',
    pl_PL:
      'Przebudowano z użyciem StartOS SDK 5.0, który wymaga StartOS 0.4.3 lub nowszego. Zatrzymanie Bitcoina nie czeka już na trwającą kontrolę stanu, a jego porty peer, ZMQ i lokalnego RPC są przekierowywane wyłącznie przez TCP. Wbudowany router I2P zaktualizowano do i2pd 3.0.',
    fr_FR:
      "Reconstruit avec le SDK 5.0 de StartOS, qui nécessite StartOS 0.4.3 ou une version ultérieure. L'arrêt de Bitcoin n'attend plus un contrôle d'état en cours, et ses ports pair, ZMQ et RPC local ne sont plus redirigés qu'en TCP. Le routeur I2P intégré passe à i2pd 3.0.",
  },
  migrations: {
    up: IMPOSSIBLE,
    // The version rolled back to sets its own target if it has the relay.
    down: async ({ effects }) => clearOnionTarget(sdk, effects, onionBinding),
    // Any line's install that has run its own copies of every migration updates here directly.
    other: {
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
