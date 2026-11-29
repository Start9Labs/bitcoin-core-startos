import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '31.3:5',
  releaseNotes: {
    en_US: 'Connections from onion peers close when Bitcoin stops.',
    es_ES:
      'Las conexiones de pares onion se cierran cuando Bitcoin se detiene.',
    de_DE:
      'Verbindungen von Onion-Peers werden geschlossen, wenn Bitcoin stoppt.',
    pl_PL:
      'Połączenia od węzłów onion są zamykane, gdy Bitcoin się zatrzymuje.',
    fr_FR:
      "Les connexions des pairs onion se ferment lorsque Bitcoin s'arrête.",
  },
  migrations: {
    up: async () => {},
    // The version rolled back to sets its own target if it has the relay.
    down: async ({ effects }) => clearOnionTarget(sdk, effects, onionBinding),
  },
})
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
