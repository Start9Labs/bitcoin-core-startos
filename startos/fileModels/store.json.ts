import { FileHelper, T, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

export const shape = z.looseObject({
  reindexBlockchain: z.boolean().catch(false),
  reindexChainstate: z.boolean().catch(false),
  fullySynced: z.boolean().catch(false),
  snapshotInUse: z.boolean().catch(false),
  enableIpc: z.boolean().catch(false),
  reattachPeerOnions: z.boolean().catch(false),
  i2pAddress: z.string().nullable().catch(null),
  standaloneI2pConfigured: z.boolean().catch(false),
})

export const storeJson = FileHelper.json(
  {
    base: sdk.volumes.main,
    subpath: '/store.json',
  },
  shape,
)

/** Records standalone I2P adoption without changing the shared config format. */
export const rememberStandaloneI2p = (effects: T.Effects) =>
  storeJson.merge(effects, { standaloneI2pConfigured: true })

/** A queued full reindex supersedes a queued chainstate rebuild. */
export const queueReindex = (
  effects: T.Effects,
  mode: 'blockchain' | 'chainstate',
) =>
  storeJson.merge(effects, {
    ...(mode === 'blockchain'
      ? { reindexBlockchain: true, reindexChainstate: false }
      : { reindexChainstate: true }),
    fullySynced: false,
  })

/**
 * Queues a reindex and restarts a running service. A service a task holds
 * stopped starts on its own once the task clears. Returns whether it restarted.
 */
export const scheduleReindex = async (
  effects: T.Effects,
  mode: 'blockchain' | 'chainstate',
): Promise<boolean> => {
  await queueReindex(effects, mode)
  const status = await sdk.getStatus(effects).once()
  if (!status?.started || status.desired.main !== 'running') return false
  await sdk.restart(effects)
  return true
}
