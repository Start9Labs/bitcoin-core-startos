import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:13',
  releaseNotes: {
    en_US:
      'Bitcoin uses less memory, especially after running for a long time.',
    es_ES:
      'Bitcoin usa menos memoria, sobre todo tras mucho tiempo en funcionamiento.',
    de_DE:
      'Bitcoin benötigt weniger Arbeitsspeicher, besonders nach längerer Laufzeit.',
    pl_PL:
      'Bitcoin zużywa mniej pamięci, zwłaszcza po długim czasie działania.',
    fr_FR:
      'Bitcoin utilise moins de mémoire, surtout après une longue période de fonctionnement.',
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
