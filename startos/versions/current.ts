import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '32.1:15',
  releaseNotes: {
    en_US:
      'The I2P router is no longer built in: I2P now runs through the separate I2Pd service. If you used I2P, it is off after this update until you complete the optional task on this service, unless I2Pd is already installed or Onlynet includes i2p. Your node keeps its I2P address. The settings of the built-in router, including any changes in i2pd.conf, do not carry over.',
    es_ES:
      'El enrutador I2P ya no viene integrado: I2P funciona ahora mediante el servicio independiente I2Pd. Si usaba I2P, queda desactivado tras esta actualización hasta que complete la tarea opcional de este servicio, salvo que I2Pd ya esté instalado u Onlynet incluya i2p. Su nodo conserva su dirección I2P. Los ajustes del enrutador integrado, incluidos los cambios en i2pd.conf, no se trasladan.',
    de_DE:
      'Der I2P-Router ist nicht mehr eingebaut: I2P läuft jetzt über den separaten Dienst I2Pd. Wenn Sie I2P genutzt haben, ist es nach diesem Update ausgeschaltet, bis Sie die optionale Aufgabe dieses Dienstes erledigen, außer I2Pd ist bereits installiert oder Onlynet enthält i2p. Ihr Knoten behält seine I2P-Adresse. Die Einstellungen des eingebauten Routers, auch Änderungen in i2pd.conf, werden nicht übernommen.',
    pl_PL:
      'Router I2P nie jest już wbudowany: I2P działa teraz przez osobną usługę I2Pd. Jeśli używano I2P, po tej aktualizacji pozostaje wyłączone do czasu wykonania opcjonalnego zadania tej usługi, chyba że I2Pd jest już zainstalowany albo Onlynet zawiera i2p. Węzeł zachowuje swój adres I2P. Ustawienia wbudowanego routera, w tym zmiany w i2pd.conf, nie są przenoszone.',
    fr_FR:
      'Le routeur I2P n’est plus intégré : I2P passe désormais par le service séparé I2Pd. Si vous utilisiez I2P, il est désactivé après cette mise à jour jusqu’à ce que vous accomplissiez la tâche facultative de ce service, sauf si I2Pd est déjà installé ou si Onlynet contient i2p. Votre nœud conserve son adresse I2P. Les réglages du routeur intégré, y compris les modifications d’i2pd.conf, ne sont pas repris.',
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
