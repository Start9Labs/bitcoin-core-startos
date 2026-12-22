import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:15',
  releaseNotes: {
    en_US:
      'The I2P router is no longer built in: I2P now runs through the separate I2Pd service. If you used I2P, it is off after this update until you complete the optional task on this service, unless I2Pd is already installed or another setting relies on I2P: Onlynet, Private Broadcast, or a manual I2P peer. In that case I2P stays on and needs I2Pd running. A newly installed I2Pd needs time to join the I2P network before your node reaches I2P peers. Your node keeps its I2P address. The settings of the built-in router, including any changes in i2pd.conf, do not carry over. Addresses attached to Bitcoin’s I2P Daemon Console are removed; add them to the I2Pd console if you need them.',
    es_ES:
      'El enrutador I2P ya no viene integrado: I2P funciona ahora mediante el servicio independiente I2Pd. Si usaba I2P, queda desactivado tras esta actualización hasta que complete la tarea opcional de este servicio, salvo que I2Pd ya esté instalado u otro ajuste dependa de I2P: Onlynet, Transmisión privada o un par I2P manual. En ese caso I2P sigue activado y necesita I2Pd en ejecución. Un I2Pd recién instalado necesita tiempo para unirse a la red I2P antes de que su nodo alcance pares I2P. Su nodo conserva su dirección I2P. Los ajustes del enrutador integrado, incluidos los cambios en i2pd.conf, no se trasladan. Se eliminan las direcciones asociadas a la consola del daemon I2P de Bitcoin; si las necesita, añádalas a la consola de I2Pd.',
    de_DE:
      'Der I2P-Router ist nicht mehr eingebaut: I2P läuft jetzt über den separaten Dienst I2Pd. Wenn Sie I2P genutzt haben, ist es nach diesem Update ausgeschaltet, bis Sie die optionale Aufgabe dieses Dienstes erledigen, außer I2Pd ist bereits installiert oder eine andere Einstellung ist auf I2P angewiesen: Onlynet, Privater Broadcast oder ein manueller I2P-Peer. Dann bleibt I2P eingeschaltet und benötigt den laufenden Dienst I2Pd. Ein neu installiertes I2Pd braucht Zeit, um dem I2P-Netz beizutreten, bevor Ihr Knoten I2P-Peers erreicht. Ihr Knoten behält seine I2P-Adresse. Die Einstellungen des eingebauten Routers, auch Änderungen in i2pd.conf, werden nicht übernommen. Adressen der I2P-Daemon-Konsole von Bitcoin werden entfernt; fügen Sie sie bei Bedarf der I2Pd-Konsole hinzu.',
    pl_PL:
      'Router I2P nie jest już wbudowany: I2P działa teraz przez osobną usługę I2Pd. Jeśli używano I2P, po tej aktualizacji pozostaje wyłączone do czasu wykonania opcjonalnego zadania tej usługi, chyba że I2Pd jest już zainstalowany albo inne ustawienie zależy od I2P: Onlynet, Prywatne rozgłaszanie lub ręcznie dodany peer I2P. Wtedy I2P pozostaje włączone i wymaga działającej usługi I2Pd. Nowo zainstalowany I2Pd potrzebuje czasu, aby dołączyć do sieci I2P, zanim węzeł połączy się z peerami I2P. Węzeł zachowuje swój adres I2P. Ustawienia wbudowanego routera, w tym zmiany w i2pd.conf, nie są przenoszone. Adresy przypisane do konsoli daemona I2P w Bitcoinie są usuwane; w razie potrzeby dodaj je do konsoli I2Pd.',
    fr_FR:
      'Le routeur I2P n’est plus intégré : I2P passe désormais par le service séparé I2Pd. Si vous utilisiez I2P, il est désactivé après cette mise à jour jusqu’à ce que vous accomplissiez la tâche facultative de ce service, sauf si I2Pd est déjà installé ou si un autre réglage dépend d’I2P : Onlynet, Diffusion privée ou un pair I2P manuel. Dans ce cas, I2P reste activé et nécessite I2Pd en cours d’exécution. Un I2Pd fraîchement installé a besoin de temps pour rejoindre le réseau I2P avant que votre nœud n’atteigne des pairs I2P. Votre nœud conserve son adresse I2P. Les réglages du routeur intégré, y compris les modifications d’i2pd.conf, ne sont pas repris. Les adresses associées à la console du démon I2P de Bitcoin sont supprimées ; ajoutez-les à la console I2Pd si nécessaire.',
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
