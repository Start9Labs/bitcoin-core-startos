import { clearOnionTarget } from 'tor-startos/startos/utils/target'
import { onionBinding } from '../init/onionTarget'
import { sdk } from '../sdk'
import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '31.3:6',
  releaseNotes: {
    en_US:
      'Bitcoin advertises a clearnet address to other nodes only when one is published on the Peer interface.',
    es_ES:
      'Bitcoin anuncia una dirección clearnet a otros nodos solo cuando hay una publicada en la interfaz Peer.',
    de_DE:
      'Bitcoin gibt anderen Knoten nur dann eine Clearnet-Adresse bekannt, wenn auf der Peer-Schnittstelle eine veröffentlicht ist.',
    pl_PL:
      'Bitcoin ogłasza innym węzłom adres clearnet tylko wtedy, gdy jest on opublikowany w interfejsie Peer.',
    fr_FR:
      "Bitcoin n'annonce une adresse clearnet aux autres nœuds que lorsqu'une adresse est publiée sur l'interface Peer.",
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
