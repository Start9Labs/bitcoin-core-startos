import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

export const shape = z.looseObject({
  reindexBlockchain: z.boolean().catch(false),
  reindexChainstate: z.boolean().catch(false),
  fullySynced: z.boolean().catch(false),
  snapshotInUse: z.boolean().catch(false),
  enableIpc: z.boolean().catch(false),
  reattachPeerOnions: z.boolean().catch(false),
  /** bitcoind's reported `prune`, keyed by the main file's `prune` it ran with. */
  observedPrune: z
    .object({ conf: z.number(), node: z.number() })
    .nullable()
    .catch(null),
})

export const storeJson = FileHelper.json(
  {
    base: sdk.volumes.main,
    subpath: '/store.json',
  },
  shape,
)
