import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:12',
  releaseNotes: {
    en_US:
      'When Bitcoin stops because its block data or databases are corrupt, StartOS now shows a task to run the reindex that repairs it, instead of restarting Bitcoin repeatedly.',
    es_ES:
      'Cuando Bitcoin se detiene porque sus datos de bloques o sus bases de datos están dañados, StartOS ahora muestra una tarea para ejecutar la reindexación que los repara, en lugar de reiniciar Bitcoin repetidamente.',
    de_DE:
      'Wenn Bitcoin wegen beschädigter Blockdaten oder Datenbanken anhält, zeigt StartOS jetzt eine Aufgabe zum Ausführen der Neuindizierung an, die sie repariert, statt Bitcoin immer wieder neu zu starten.',
    pl_PL:
      'Gdy Bitcoin zatrzymuje się z powodu uszkodzonych danych bloków lub baz danych, StartOS pokazuje teraz zadanie uruchomienia przeindeksowania, które je naprawia, zamiast wielokrotnie restartować Bitcoin.',
    fr_FR:
      "Lorsque Bitcoin s'arrête parce que ses données de blocs ou ses bases de données sont corrompues, StartOS affiche désormais une tâche pour lancer la réindexation qui les répare, au lieu de redémarrer Bitcoin en boucle.",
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
