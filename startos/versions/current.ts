import { VersionInfo } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { rootDir } from '../utils'
import { moveLegacyWallets } from '../walletLayout'

export const current = VersionInfo.of({
  version: '31.3:9',
  releaseNotes: {
    en_US:
      'Rebuilt with StartOS SDK 5.0, which requires StartOS 0.4.3 or newer. Stopping Bitcoin no longer waits on a health check that is still running, and its peer, ZMQ and local RPC ports are forwarded over TCP only. The built-in I2P router is updated to i2pd 3.0. When a number setting appears more than once in bitcoin.conf, the configuration actions now show and keep the value Bitcoin uses. Wallets using the default location move into the wallets folder, so backups keep wallets named after blockchain data folders. Backups no longer include the temporary chainstate and download of Download UTXO Snapshot. After a restore, Download UTXO Snapshot is offered again until the node has synced. Pruning set in a file that bitcoin.conf includes is now detected, so services using Bitcoin can still fetch old blocks over RPC.',
    es_ES:
      'Reconstruido con el SDK 5.0 de StartOS, que requiere StartOS 0.4.3 o posterior. Detener Bitcoin ya no espera a una comprobación de estado en curso, y sus puertos de pares, ZMQ y RPC local se reenvían solo por TCP. El enrutador I2P integrado se actualiza a i2pd 3.0. Cuando un ajuste numérico aparece más de una vez en bitcoin.conf, las acciones de configuración ahora muestran y conservan el valor que usa Bitcoin. Los monederos de la ubicación predeterminada se trasladan a la carpeta wallets, para que las copias de seguridad incluyan los que tienen el mismo nombre que una carpeta de datos de la cadena. Las copias de seguridad ya no incluyen el chainstate temporal ni la descarga de Descargar instantánea UTXO. Tras una restauración, Descargar instantánea UTXO vuelve a ofrecerse hasta que el nodo se haya sincronizado. Ahora se detecta la poda configurada en un archivo que incluye bitcoin.conf, de modo que los servicios que usan Bitcoin pueden seguir obteniendo bloques antiguos por RPC.',
    de_DE:
      'Mit StartOS SDK 5.0 neu gebaut, das StartOS 0.4.3 oder neuer erfordert. Das Stoppen von Bitcoin wartet nicht mehr auf eine laufende Zustandsprüfung, und seine Peer-, ZMQ- und lokalen RPC-Ports werden nur noch über TCP weitergeleitet. Der eingebaute I2P-Router wird auf i2pd 3.0 aktualisiert. Wenn eine numerische Einstellung mehrfach in bitcoin.conf steht, zeigen und behalten die Konfigurationsaktionen jetzt den Wert, den Bitcoin verwendet. Wallets am Standardpfad werden in den Ordner wallets verschoben, sodass Backups auch Wallets mit dem Namen eines Blockchain-Datenordners enthalten. Backups enthalten den temporären Chainstate und den Download von „UTXO-Snapshot herunterladen“ nicht mehr. Nach einer Wiederherstellung wird „UTXO-Snapshot herunterladen“ wieder angeboten, bis der Node synchronisiert ist. Pruning, das in einer von bitcoin.conf eingebundenen Datei eingestellt ist, wird jetzt erkannt, sodass Dienste, die Bitcoin nutzen, alte Blöcke weiterhin über RPC abrufen können.',
    pl_PL:
      'Przebudowano z użyciem StartOS SDK 5.0, który wymaga StartOS 0.4.3 lub nowszego. Zatrzymanie Bitcoina nie czeka już na trwającą kontrolę stanu, a jego porty peer, ZMQ i lokalnego RPC są przekierowywane wyłącznie przez TCP. Wbudowany router I2P zaktualizowano do i2pd 3.0. Gdy ustawienie liczbowe występuje w bitcoin.conf więcej niż raz, akcje konfiguracji pokazują i zachowują teraz wartość, której używa Bitcoin. Portfele w domyślnej lokalizacji są przenoszone do folderu wallets, dzięki czemu kopie zapasowe obejmują też portfele o nazwach katalogów danych łańcucha bloków. Kopie zapasowe nie zawierają już tymczasowego chainstate ani pobranego pliku akcji Pobierz migawkę UTXO. Po przywróceniu akcja Pobierz migawkę UTXO jest ponownie dostępna, dopóki węzeł się nie zsynchronizuje. Przycinanie ustawione w pliku dołączanym przez bitcoin.conf jest teraz wykrywane, dzięki czemu usługi korzystające z Bitcoina nadal mogą pobierać stare bloki przez RPC.',
    fr_FR:
      "Reconstruit avec le SDK 5.0 de StartOS, qui nécessite StartOS 0.4.3 ou une version ultérieure. L'arrêt de Bitcoin n'attend plus un contrôle d'état en cours, et ses ports pair, ZMQ et RPC local ne sont plus redirigés qu'en TCP. Le routeur I2P intégré passe à i2pd 3.0. Lorsqu’un réglage numérique apparaît plusieurs fois dans bitcoin.conf, les actions de configuration affichent et conservent désormais la valeur utilisée par Bitcoin. Les portefeuilles à l’emplacement par défaut sont déplacés dans le dossier wallets, de sorte que les sauvegardes incluent aussi ceux qui portent le nom d’un dossier de données de la blockchain. Les sauvegardes n’incluent plus le chainstate temporaire ni le téléchargement de Télécharger l’instantané UTXO. Après une restauration, Télécharger l’instantané UTXO est de nouveau proposé jusqu’à ce que le nœud soit synchronisé. L’élagage défini dans un fichier inclus par bitcoin.conf est désormais détecté, de sorte que les services utilisant Bitcoin peuvent toujours récupérer d’anciens blocs via RPC.",
  },
  migrations: {
    // 31.3:8 data can still have wallets at the datadir root.
    up: () => moveLegacyWallets(sdk.volumes.main.path, rootDir),
    // Older Core releases also default to wallets/ when it exists.
    down: async () => {},
  },
})
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
