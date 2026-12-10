import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '31.3:8',
  releaseNotes: {
    en_US:
      'Rebuilt with StartOS SDK 5.0, which requires StartOS 0.4.3 or newer. Stopping Bitcoin no longer waits on a health check that is still running, and its peer, ZMQ and local RPC ports are forwarded over TCP only. The built-in I2P router is updated to i2pd 3.0. Backups no longer include the Bitcoin log file, the saved mempool, or a UTXO snapshot still being downloaded or validated. After a restore, Download UTXO Snapshot is available while Bitcoin syncs again.',
    es_ES:
      'Reconstruido con el SDK 5.0 de StartOS, que requiere StartOS 0.4.3 o posterior. Detener Bitcoin ya no espera a una comprobación de estado en curso, y sus puertos de pares, ZMQ y RPC local se reenvían solo por TCP. El enrutador I2P integrado se actualiza a i2pd 3.0. Las copias de seguridad ya no incluyen el archivo de registro de Bitcoin, la mempool guardada ni una instantánea UTXO que aún se esté descargando o validando. Tras una restauración, Descargar instantánea UTXO está disponible mientras Bitcoin se sincroniza de nuevo.',
    de_DE:
      'Mit StartOS SDK 5.0 neu gebaut, das StartOS 0.4.3 oder neuer erfordert. Das Stoppen von Bitcoin wartet nicht mehr auf eine laufende Zustandsprüfung, und seine Peer-, ZMQ- und lokalen RPC-Ports werden nur noch über TCP weitergeleitet. Der eingebaute I2P-Router wird auf i2pd 3.0 aktualisiert. Sicherungen enthalten nicht mehr die Protokolldatei von Bitcoin, den gespeicherten Mempool oder einen UTXO-Snapshot, der noch heruntergeladen oder validiert wird. Nach einer Wiederherstellung ist UTXO-Snapshot herunterladen verfügbar, während Bitcoin erneut synchronisiert.',
    pl_PL:
      'Przebudowano z użyciem StartOS SDK 5.0, który wymaga StartOS 0.4.3 lub nowszego. Zatrzymanie Bitcoina nie czeka już na trwającą kontrolę stanu, a jego porty peer, ZMQ i lokalnego RPC są przekierowywane wyłącznie przez TCP. Wbudowany router I2P zaktualizowano do i2pd 3.0. Kopie zapasowe nie zawierają już pliku dziennika Bitcoina, zapisanego mempoola ani migawki UTXO, która jest jeszcze pobierana lub weryfikowana. Po przywróceniu akcja Pobierz migawkę UTXO jest dostępna podczas ponownej synchronizacji Bitcoina.',
    fr_FR:
      "Reconstruit avec le SDK 5.0 de StartOS, qui nécessite StartOS 0.4.3 ou une version ultérieure. L'arrêt de Bitcoin n'attend plus un contrôle d'état en cours, et ses ports pair, ZMQ et RPC local ne sont plus redirigés qu'en TCP. Le routeur I2P intégré passe à i2pd 3.0. Les sauvegardes n’incluent plus le fichier journal de Bitcoin, la mempool enregistrée, ni un instantané UTXO encore en cours de téléchargement ou de validation. Après une restauration, Télécharger l’instantané UTXO est disponible pendant que Bitcoin se resynchronise.",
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
