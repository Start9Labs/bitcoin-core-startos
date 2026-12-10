import type { VerbatimIniEntry } from './fileModels/bitcoinConfSyntax'
import { T } from '@start9labs/start-sdk'
import { rm } from 'fs/promises'
import { sdk } from './sdk'

// Host ids (the `sdk.MultiHost.of` groups) — distinct from the interface ids
// exported on them. Used for `sdk.host.getOwn`/`get` lookups.
export const rpcHostId = 'rpc'
export const peerHostId = 'peer'
export const zmqHostId = 'zmq'
export const i2pConsoleHostId = 'i2p-console'

/**
 * The whitelisted p2p listener, for services on the LXC bridge. Bound without
 * an exported interface, so it is reachable only over the bridge — a dependent
 * resolves it with `sdk.host.getBridgeAddress({ hostId: peerLocalHostId,
 * internalPort: peerPortLocal })`.
 *
 * A dependent that fetches blocks over p2p (electrs, NBXplorer) must use this
 * host rather than `peerHostId`: the latter maps onto the plain `bind`, where
 * it lands with no permissions alongside public inbound peers.
 */
export const peerLocalHostId = 'peer-local'

// Interface ids (the exported service interfaces on the hosts above).
export const rpcInterfaceId = 'rpc'
export const peerInterfaceId = 'peer'

export const zmqPortBlock = 28332
export const zmqPortTransaction = 28333

/** Host-side port the public `peer` binding prefers — the canonical p2p port. */
export const peerPortExternal = 8333
/** Container port bitcoind plain-binds (`bind`); the `peer` binding maps here. */
export const peerPortInternal = 58333
/** Container port bitcoind whitelists (`whitebind`); the `peer-local` binding maps here. */
export const peerPortLocal = 58334
/** Container port Tor forwards onion peers to; relayed to `peerPortOnionLoopback`. */
export const peerPortOnion = 58335
/** Port bitcoind binds `=onion` on loopback, where Core expects its Tor peers to arrive from. */
export const peerPortOnionLoopback = 58336

export const rpcPort = 8332
export const rpcPortPruned = 58332

export const rpcbind = `0.0.0.0:${rpcPort}`
export const rpcbindPruned = `127.0.0.1:${rpcPortPruned}`

export const rpcallowip = '0.0.0.0/0'
export const rpcallowipPruned = '127.0.0.1/32'

export const rootDir = '/root/.bitcoin'
export const rpccookiefile = '.cookie'

export const snapshotDownloadMount = 'tmp'
/** Backups omit this scratch subtree, not its siblings. */
export const snapshotDownloadDir = `${snapshotDownloadMount}/snap`

/** The volume dependents mount read-only for RPC, holding copies bitcoind never touches — mount the volume, never a file in it, which each start replaces. */
export const rpcVolumeId = 'public'
export const rpcCookieName = '.cookie'
/** bitcoind's `prune` setting, `0` when unpruned. */
export const rpcPruneName = 'prune'

export const i2pSamPort = 7656
export const i2pUiPort = 7070
export const i2pControlPort = 7650
export const i2pSocksPort = 4447

export const i2PSamAddress = `127.0.0.1:${i2pSamPort}`

export const bitcoinMounts = sdk.Mounts.of().mountVolume({
  volume: sdk.volumes.main,
  subpath: null,
  mountpoint: rootDir,
  readonly: false,
})

export async function deleteIndex(
  effects: T.Effects,
  index: 'blockfilter' | 'coinstatsindex' | 'txindex',
) {
  await sdk.SubContainer.withTemp(
    effects,
    { imageId: 'bitcoind' },
    bitcoinMounts,
    `delete-${index}`,
    async (subc) => {
      await rm(`${subc.rootfs}${rootDir}/indexes/${index}`, {
        recursive: true,
        force: true,
      })
    },
  )
}

export type GetNetworkInfo = {
  networkactive: boolean
  connections: number
  connections_in: number
  connections_out: number
}

export type GetBlockchainInfo = {
  chain: string
  blocks: number
  headers: number
  bestblockhash: string
  difficulty: number
  mediantime: number
  verificationprogress: number
  initialblockdownload: boolean
  chainwork: string
  size_on_disk: number
  pruned: boolean
  pruneheight?: number
  automatic_pruning?: boolean
  prune_target_size?: number
  softforks: Record<
    string,
    {
      type: string
      bip9?: {
        status: string
        bit?: number
        start_time: number
        timeout: number
        since: number
        statistics?: {
          period: number
          threshold: number
          elapsed: number
          count: number
          possible: boolean
        }
      }
      height?: number
      active: boolean
    }
  >
  warnings: string
}

/** RPC connection args shared by bitcoin-cli and shell-script wrappers. */
export type ChainTip = {
  height: number
  hash: string
  branchlen: number
  status:
    | 'active'
    | 'invalid'
    | 'headers-only'
    | 'valid-headers'
    | 'valid-fork'
    | 'unknown'
}

export type GetChainstates = {
  headers: number
  chainstates: {
    blocks: number
    snapshot_blockhash?: string
    validated: boolean
  }[]
}

/** bitcoind's `prune` setting as getblockchaininfo reports it, in MiB. */
export const reportedPrune = (
  info: Pick<
    GetBlockchainInfo,
    'pruned' | 'automatic_pruning' | 'prune_target_size'
  >,
) =>
  !info.pruned
    ? 0
    : info.automatic_pruning && info.prune_target_size
      ? Math.round(info.prune_target_size / 2 ** 20)
      : 1

/**
 * The `prune` bitcoind runs with: its last report under this main-file value,
 * else the main file's. An included file can set what the main file does not.
 */
export const effectivePrune = (
  confPrune: number,
  observed: { conf: number; node: number } | null,
) => (observed?.conf === confPrune ? observed.node : confPrune)

export function rpcArgs(opts: { prune: boolean }): string[] {
  return [
    `-conf=${rootDir}/bitcoin.conf`,
    `-rpccookiefile=${rootDir}/${rpccookiefile}`,
    `-rpcport=${opts.prune ? rpcPortPruned : rpcPort}`,
  ]
}

/** Full bitcoin-cli command prefix for actions running in temp subcontainers. */
export function bitcoinCliArgs(opts: { prune: boolean }): string[] {
  return ['bitcoin-cli', ...rpcArgs(opts)]
}

export const zmqBundle = {
  zmqpubrawblock: `tcp://[::]:${zmqPortBlock}`,
  zmqpubhashblock: `tcp://[::]:${zmqPortBlock}`,
  zmqpubrawtx: `tcp://[::]:${zmqPortTransaction}`,
  zmqpubhashtx: `tcp://[::]:${zmqPortTransaction}`,
  zmqpubsequence: `tcp://[::]:${zmqPortTransaction}`,
}

/** Groups INI entries by section and key, retaining repeated values. */
export function collectVerbatimIni(
  entries: Iterable<VerbatimIniEntry>,
): Record<string, unknown> {
  const conf: Record<string, unknown> = Object.create(null)
  const sections: Record<string, Record<string, unknown>> = Object.create(null)
  for (const [section, key, value] of entries) {
    const group =
      section === undefined ? conf : (sections[section] ??= Object.create(null))
    group[key] = Object.hasOwn(group, key) ? [group[key], value].flat() : value
  }
  for (const [name, section] of Object.entries(sections)) conf[name] ??= section
  return conf
}

export const isIniSection = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** Writes INI values verbatim, omitting values containing `#` or a line break. */
export function stringifyVerbatimIni(
  conf: Record<string, unknown>,
  section?: string,
): string {
  let text = ''
  for (const [key, value] of Object.entries(conf))
    if (value !== undefined && !isIniSection(value))
      for (const v of [value].flat().map(String))
        if (!/[#\r\n]/.test(v)) text += `${key}=${v}\n`
  if (section && text) text = `[${section}]\n${text}`
  for (const [key, value] of Object.entries(conf))
    if (isIniSection(value)) {
      const child = stringifyVerbatimIni(
        value,
        section ? `${section}.${key}` : key,
      )
      text += text && child ? `\n${child}` : child
    }
  return text
}

export {
  readVerbatimIni,
  type VerbatimIniEntry,
} from './fileModels/bitcoinConfSyntax'
