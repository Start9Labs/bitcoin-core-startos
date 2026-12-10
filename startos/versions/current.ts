import { VersionInfo } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { rootDir } from '../utils'
import { moveLegacyWallets } from '../walletLayout'

export const current = VersionInfo.of({
  version: '32.1:10',
  releaseNotes: {
    en_US:
      'Stopping Bitcoin no longer waits for a running health check. An empty Connect list in Peer Settings turns off automatic outbound connections. The built-in I2P router now uses i2pd 3.0. When a number setting appears more than once in bitcoin.conf, the configuration actions now show and keep the value Bitcoin uses. Wallets using the default location move into the wallets folder, so backups keep wallets named after blockchain data folders. Backups no longer include the temporary chainstate and download of Download UTXO Snapshot. After a restore, Download UTXO Snapshot is offered again until the node has synced. Pruning set in a file that bitcoin.conf includes is now detected, so services using Bitcoin can still fetch old blocks over RPC.',
    es_ES:
      'Detener Bitcoin ya no espera a una comprobación de estado en curso. Una lista vacía en el modo Conectar de los ajustes de pares desactiva las conexiones salientes automáticas. El enrutador I2P integrado ahora usa i2pd 3.0. Cuando un ajuste numérico aparece más de una vez en bitcoin.conf, las acciones de configuración ahora muestran y conservan el valor que usa Bitcoin. Los monederos de la ubicación predeterminada se trasladan a la carpeta wallets, para que las copias de seguridad incluyan los que tienen el mismo nombre que una carpeta de datos de la cadena. Las copias de seguridad ya no incluyen el chainstate temporal ni la descarga de Descargar instantánea UTXO. Tras una restauración, Descargar instantánea UTXO vuelve a ofrecerse hasta que el nodo se haya sincronizado. Ahora se detecta la poda configurada en un archivo que incluye bitcoin.conf, de modo que los servicios que usan Bitcoin pueden seguir obteniendo bloques antiguos por RPC.',
    de_DE:
      'Das Stoppen von Bitcoin wartet nicht mehr auf eine laufende Zustandsprüfung. Eine leere Liste im Modus Verbinden deaktiviert automatische ausgehende Verbindungen. Der integrierte I2P-Router verwendet jetzt i2pd 3.0. Wenn eine numerische Einstellung mehrfach in bitcoin.conf steht, zeigen und behalten die Konfigurationsaktionen jetzt den Wert, den Bitcoin verwendet. Wallets am Standardpfad werden in den Ordner wallets verschoben, sodass Backups auch Wallets mit dem Namen eines Blockchain-Datenordners enthalten. Backups enthalten den temporären Chainstate und den Download von „UTXO-Snapshot herunterladen“ nicht mehr. Nach einer Wiederherstellung wird „UTXO-Snapshot herunterladen“ wieder angeboten, bis der Node synchronisiert ist. Pruning, das in einer von bitcoin.conf eingebundenen Datei eingestellt ist, wird jetzt erkannt, sodass Dienste, die Bitcoin nutzen, alte Blöcke weiterhin über RPC abrufen können.',
    pl_PL:
      'Zatrzymanie Bitcoina nie czeka już na trwającą kontrolę stanu. Pusta lista w trybie Połącz wyłącza automatyczne połączenia wychodzące. Wbudowany router I2P korzysta teraz z i2pd 3.0. Gdy ustawienie liczbowe występuje w bitcoin.conf więcej niż raz, akcje konfiguracji pokazują i zachowują teraz wartość, której używa Bitcoin. Portfele w domyślnej lokalizacji są przenoszone do folderu wallets, dzięki czemu kopie zapasowe obejmują też portfele o nazwach katalogów danych łańcucha bloków. Kopie zapasowe nie zawierają już tymczasowego chainstate ani pobranego pliku akcji Pobierz migawkę UTXO. Po przywróceniu akcja Pobierz migawkę UTXO jest ponownie dostępna, dopóki węzeł się nie zsynchronizuje. Przycinanie ustawione w pliku dołączanym przez bitcoin.conf jest teraz wykrywane, dzięki czemu usługi korzystające z Bitcoina nadal mogą pobierać stare bloki przez RPC.',
    fr_FR:
      'L’arrêt de Bitcoin n’attend plus la fin d’un contrôle d’état en cours. Une liste vide en mode Connecter désactive les connexions sortantes automatiques. Le routeur I2P intégré utilise désormais i2pd 3.0. Lorsqu’un réglage numérique apparaît plusieurs fois dans bitcoin.conf, les actions de configuration affichent et conservent désormais la valeur utilisée par Bitcoin. Les portefeuilles à l’emplacement par défaut sont déplacés dans le dossier wallets, de sorte que les sauvegardes incluent aussi ceux qui portent le nom d’un dossier de données de la blockchain. Les sauvegardes n’incluent plus le chainstate temporaire ni le téléchargement de Télécharger l’instantané UTXO. Après une restauration, Télécharger l’instantané UTXO est de nouveau proposé jusqu’à ce que le nœud soit synchronisé. L’élagage défini dans un fichier inclus par bitcoin.conf est désormais détecté, de sorte que les services utilisant Bitcoin peuvent toujours récupérer d’anciens blocs via RPC.',
  },
  migrations: {
    // 32.1:9 data can still have wallets at the datadir root.
    up: () => moveLegacyWallets(sdk.volumes.main.path, rootDir),
    // Older Core releases also default to wallets/ when it exists.
    down: async () => {},
  },
})
  .satisfies('31.2:5')
  .satisfies('30.4:4')
  .satisfies('29.5:4')
  .satisfies('28.4:42')
