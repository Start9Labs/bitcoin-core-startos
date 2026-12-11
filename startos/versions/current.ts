import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:11',
  releaseNotes: {
    en_US: 'Maintenance release with no user-visible changes.',
    es_ES: 'Versión de mantenimiento sin cambios visibles para el usuario.',
    de_DE: 'Wartungsversion ohne für Nutzer sichtbare Änderungen.',
    pl_PL: 'Wydanie konserwacyjne bez zmian widocznych dla użytkownika.',
    fr_FR: 'Version de maintenance sans changement visible pour l’utilisateur.',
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
