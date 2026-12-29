import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '31.4:0',
  releaseNotes: {
    en_US:
      'Updated Bitcoin Core to 31.4, a maintenance release. When a peer misbehaves, other peers sharing its address are no longer disconnected along with it, and one of the servers used to find the first peers moves to its new address. Full notes: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-31.4.md',
    es_ES:
      'Bitcoin Core se actualiza a 31.4, una versión de mantenimiento. Cuando un par se comporta mal, ya no se desconecta a los demás pares que comparten su dirección, y uno de los servidores usados para encontrar los primeros pares pasa a su nueva dirección. Notas completas: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-31.4.md',
    de_DE:
      'Bitcoin Core wurde auf 31.4 aktualisiert, ein Wartungsrelease. Wenn sich ein Peer fehlverhält, werden andere Peers mit derselben Adresse nicht mehr mit ihm getrennt, und einer der Server, über die die ersten Peers gefunden werden, wechselt zu seiner neuen Adresse. Vollständige Hinweise: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-31.4.md',
    pl_PL:
      'Zaktualizowano Bitcoin Core do wersji 31.4 – wydania serwisowego. Gdy peer zachowuje się nieprawidłowo, inne peery o tym samym adresie nie są już rozłączane razem z nim, a jeden z serwerów używanych do znajdowania pierwszych peerów przechodzi na nowy adres. Pełne informacje: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-31.4.md',
    fr_FR:
      'Bitcoin Core passe à la version 31.4, une version de maintenance. Lorsqu’un pair se comporte mal, les autres pairs partageant son adresse ne sont plus déconnectés avec lui, et l’un des serveurs servant à trouver les premiers pairs passe à sa nouvelle adresse. Notes complètes : https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-31.4.md',
  },
  migrations: {
    up: async () => {},
    down: async () => {},
  },
})
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
