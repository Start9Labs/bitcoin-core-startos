import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:6',
  releaseNotes: {
    en_US:
      'Bitcoin accepts up to 64 RPC connections at once by default, so services such as Electrs can run alongside it without stalling its health checks or other services that use it. Adjust the limit under Max RPC Connections in RPC Settings. Connections from onion peers close when Bitcoin stops.',
    es_ES:
      'Bitcoin acepta por defecto hasta 64 conexiones RPC a la vez, de modo que servicios como Electrs pueden funcionar junto a él sin bloquear sus comprobaciones de estado ni otros servicios que lo usan. Ajuste el límite en Máximo de conexiones RPC, dentro de la configuración RPC. Las conexiones de pares onion se cierran cuando Bitcoin se detiene.',
    de_DE:
      'Bitcoin akzeptiert standardmäßig bis zu 64 RPC-Verbindungen gleichzeitig, sodass Dienste wie Electrs neben ihm laufen können, ohne seine Zustandsprüfungen oder andere Dienste, die es nutzen, aufzuhalten. Das Limit lässt sich unter Maximale RPC-Verbindungen in den RPC-Einstellungen anpassen. Verbindungen von Onion-Peers werden geschlossen, wenn Bitcoin stoppt.',
    pl_PL:
      'Bitcoin domyślnie przyjmuje do 64 połączeń RPC jednocześnie, dzięki czemu usługi takie jak Electrs mogą działać obok niego bez blokowania jego kontroli stanu ani innych usług, które z niego korzystają. Limit można zmienić w polu Maksymalna liczba połączeń RPC w ustawieniach RPC. Połączenia od węzłów onion są zamykane, gdy Bitcoin się zatrzymuje.',
    fr_FR:
      "Bitcoin accepte par défaut jusqu'à 64 connexions RPC simultanées, afin que des services comme Electrs puissent fonctionner à ses côtés sans bloquer ses contrôles d'état ni les autres services qui l'utilisent. Ajustez la limite dans Connexions RPC maximales, dans les paramètres RPC. Les connexions des pairs onion se ferment lorsque Bitcoin s'arrête.",
  },
  migrations: {
    up: IMPOSSIBLE,
    // The version rolled back to sets its own target if it has the relay.
    down: async ({ effects }) => clearOnionTarget(sdk, effects, onionBinding),
    // Any line's install that has run its own copies of every migration updates here directly.
    other: {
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
