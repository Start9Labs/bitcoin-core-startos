import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '30.6:0',
  releaseNotes: {
    en_US:
      'Updated Bitcoin Core to 30.6, a small maintenance release. It replaces the address of one of the servers a new node asks for its first peers; an established node should notice no difference. Full release notes: https://github.com/bitcoin/bitcoin/blob/v30.6/doc/release-notes.md',
    es_ES:
      'Bitcoin Core actualizado a 30.6, una pequeña versión de mantenimiento. Sustituye la dirección de uno de los servidores a los que un nodo nuevo pide sus primeros pares; en un nodo ya establecido no debería notarse ninguna diferencia. Notas completas: https://github.com/bitcoin/bitcoin/blob/v30.6/doc/release-notes.md',
    de_DE:
      'Bitcoin Core auf 30.6 aktualisiert, eine kleine Wartungsversion. Sie ersetzt die Adresse eines der Server, bei denen ein neuer Knoten seine ersten Peers erfragt; bei einem bereits etablierten Knoten sollte kein Unterschied auffallen. Vollständige Versionshinweise: https://github.com/bitcoin/bitcoin/blob/v30.6/doc/release-notes.md',
    pl_PL:
      'Zaktualizowano Bitcoin Core do 30.6, niewielkiego wydania serwisowego. Zmienia ono adres jednego z serwerów, które nowy węzeł pyta o pierwszych peerów; w działającym już węźle nie powinno być widać różnicy. Pełne informacje o wydaniu: https://github.com/bitcoin/bitcoin/blob/v30.6/doc/release-notes.md',
    fr_FR:
      'Bitcoin Core mis à jour vers 30.6, une petite version de maintenance. Elle remplace l’adresse de l’un des serveurs auxquels un nouveau nœud demande ses premiers pairs ; un nœud déjà établi ne devrait constater aucune différence. Notes de version complètes : https://github.com/bitcoin/bitcoin/blob/v30.6/doc/release-notes.md',
  },
  migrations: {
    up: async () => {},
    down: async () => {},
  },
})
  .satisfies('29.5:4')
  .satisfies('28.4:42')
