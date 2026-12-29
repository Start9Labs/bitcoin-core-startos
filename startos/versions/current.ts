import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.2:0',
  releaseNotes: {
    en_US:
      'Updated Bitcoin Core to 32.2, a maintenance release. When a peer misbehaves, other peers sharing its address are no longer disconnected along with it. Blocks and transactions packed with many tiny pieces of witness data now take less memory. Full notes: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-32.2.md',
    es_ES:
      'Bitcoin Core se actualiza a 32.2, una versión de mantenimiento. Cuando un par se comporta mal, ya no se desconecta a los demás pares que comparten su dirección. Los bloques y transacciones con muchos fragmentos diminutos de datos de testigo ocupan ahora menos memoria. Notas completas: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-32.2.md',
    de_DE:
      'Bitcoin Core wurde auf 32.2 aktualisiert, ein Wartungsrelease. Wenn sich ein Peer fehlverhält, werden andere Peers mit derselben Adresse nicht mehr mit ihm getrennt. Blöcke und Transaktionen mit vielen winzigen Witness-Datenelementen belegen jetzt weniger Arbeitsspeicher. Vollständige Hinweise: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-32.2.md',
    pl_PL:
      'Zaktualizowano Bitcoin Core do wersji 32.2 – wydania serwisowego. Gdy peer zachowuje się nieprawidłowo, inne peery o tym samym adresie nie są już rozłączane razem z nim. Bloki i transakcje z wieloma drobnymi elementami danych witness zajmują teraz mniej pamięci. Pełne informacje: https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-32.2.md',
    fr_FR:
      'Bitcoin Core passe à la version 32.2, une version de maintenance. Lorsqu’un pair se comporte mal, les autres pairs partageant son adresse ne sont plus déconnectés avec lui. Les blocs et transactions contenant de très nombreux petits éléments de données témoin occupent désormais moins de mémoire. Notes complètes : https://github.com/bitcoin/bitcoin/blob/master/doc/release-notes/release-notes-32.2.md',
  },
  migrations: {
    up: async () => {},
    down: async () => {},
  },
})
  .satisfies('31.2:5')
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
