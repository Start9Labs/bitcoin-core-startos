import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:14',
  releaseNotes: {
    en_US:
      'Initial sync is faster. The reduced memory use applies from the first restart after the sync completes.',
    es_ES:
      'La sincronización inicial es más rápida. El menor uso de memoria se aplica desde el primer reinicio tras completarse la sincronización.',
    de_DE:
      'Die erste Synchronisierung ist schneller. Der geringere Speicherbedarf gilt ab dem ersten Neustart nach Abschluss der Synchronisierung.',
    pl_PL:
      'Początkowa synchronizacja jest szybsza. Mniejsze zużycie pamięci obowiązuje od pierwszego restartu po zakończeniu synchronizacji.',
    fr_FR:
      "La synchronisation initiale est plus rapide. La réduction de l'utilisation de la mémoire s'applique dès le premier redémarrage après la fin de la synchronisation.",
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
