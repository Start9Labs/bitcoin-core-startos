import { healthFns, TOML, utils } from '@start9labs/start-sdk'
import { access, readFile, rename, rm, writeFile } from 'fs/promises'
import { request } from 'node:https'
import { socksHostId, socksPort } from 'tor-startos/startos/utils'
import { reindexBlockchain as reindexBlockchainAction } from './actions/reindexBlockchain'
import {
  prunedChainstateReason,
  reindexChainstate as reindexChainstateAction,
  reindexChainstateTaskId,
} from './actions/reindexChainstate'
import { type FatalErrorKind, watchFatalErrors } from './fatalErrors'
import {
  bitcoinConfFile,
  expectsOutboundPeers,
} from './fileModels/bitcoin.conf'
import { i2pdConfFile } from './fileModels/i2pd.conf'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { CHURN_FAMILY_COUNT, i2pdLogFilter } from './i2pdLogFilter'
import { sdk } from './sdk'
import {
  bitcoinCliArgs,
  bitcoinMounts,
  ChainTip,
  GetBlockchainInfo,
  GetChainstates,
  GetNetworkInfo,
  ipcSocketPath,
  peerPortOnion,
  peerPortOnionLoopback,
  rootDir,
  rpccookiefile,
  rpcPort,
  rpcPortLocal,
  rpcCookieName,
  rpcPruneName,
  rpcVolumeId,
} from './utils'
import { cleanOldChainstates } from './walletLayout'

const ipcSocketFile = `${rootDir}/ipc/bitcoin-core.sock`

type I2pControlEndpoint = { address: '127.0.0.1'; port: number }

const i2pControlRpc = <T>(
  endpoint: I2pControlEndpoint,
  signal: AbortSignal,
  method: string,
  params: Record<string, unknown>,
) =>
  new Promise<{ result?: T; error?: { code: number } }>((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    const req = request(
      {
        hostname: endpoint.address,
        port: endpoint.port,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        // I2PControl serves a self-signed certificate on loopback.
        rejectUnauthorized: false,
        signal,
      },
      (res) => {
        let data = ''
        res.on('error', reject)
        res.on('data', (chunk: string) => (data += chunk))
        res.on('end', () => {
          try {
            resolve(JSON.parse(data))
          } catch {
            reject(new Error('Invalid JSON'))
          }
        })
      },
    )
    req.on('error', reject)
    req.end(body)
  })

const invalidTokenCode = -32602

const i2pInfoFields = {
  'i2p.router.net.error': null,
  'i2p.router.net.error.v6': null,
  'i2p.router.netdb.knownpeers': null,
  'i2p.router.netdb.activepeers': null,
}
type I2pRouterInfo = Partial<Record<keyof typeof i2pInfoFields, number>>

// i2pd RouterError codes for clock skew, offline, and exhausted descriptors.
const i2pRouterFailures = new Set([1, 2, 5])

// I2PControl tokens expire after an hour or when the router restarts.
const i2pControlRouterInfo = (
  control: I2pControlEndpoint & { password: string },
) => {
  let token: string | undefined

  return async (signal: AbortSignal) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!token) {
        const auth = await i2pControlRpc<{ Token: string }>(
          control,
          signal,
          'Authenticate',
          { API: 1, Password: control.password },
        )
        signal.throwIfAborted()
        token = auth?.result?.Token
        if (!token) return
      }
      const info = await i2pControlRpc<I2pRouterInfo>(
        control,
        signal,
        'RouterInfo',
        { ...i2pInfoFields, Token: token },
      )
      signal.throwIfAborted()
      if (info?.error?.code !== invalidTokenCode) return info?.result
      token = undefined
    }
  }
}

/**
 * "Still starting", carrying bitcoind's own reason when it gave one.
 * bitcoin-cli exits |code| and writes `error code: <n>`, `error message:`, then
 * the message; -28 is RPC_IN_WARMUP, whose message is the startup step the node
 * is on ("Verifying blocks…", or "Replaying blocks…" after an unclean stop).
 */
const startingResult = (res: {
  exitCode: number | null
  stderr: string | Buffer
}) => {
  const step =
    res.exitCode === 28
      ? String(res.stderr).split('\n').slice(2).join('\n').trim()
      : ''
  return {
    result: 'starting' as const,
    message: step
      ? i18n('Bitcoin is starting: ${step}', { step })
      : i18n('Bitcoin is starting…'),
  }
}

/** getindexinfo's keys, as the settings screens label them. */
const indexLabel = (name: string) =>
  name === 'txindex'
    ? i18n('Transaction Index')
    : name === 'basic block filter index'
      ? i18n('Block Filter Index')
      : name === 'coinstatsindex'
        ? i18n('Coinstats Index')
        : name

const reindexReasons = {
  'corrupt-block':
    'Bitcoin found a corrupt block on disk. This may indicate failing hardware such as memory.',
  'block-database': 'Bitcoin found unreadable or corrupt block data.',
  chainstate: 'Bitcoin could not load its chainstate database.',
  'pruned-chainstate': prunedChainstateReason,
} as const satisfies Record<FatalErrorKind, string>

export const main = sdk.setupMain(async ({ effects }) => {
  /**
   * ======================== Setup (optional) ========================
   */
  console.log('Starting Bitcoin!')

  // get store.json but don't watch for changes
  const store = await storeJson.read().once()
  if (!store) {
    throw new Error('No store')
  }
  // get bitcoin.conf and watch for changes
  const bitcoinConf = await bitcoinConfFile.read().const(effects)
  if (!bitcoinConf) {
    throw new Error('No bitcoin.conf')
  }

  // get i2pd.conf and watch for changes
  const i2pdConf = await i2pdConfFile.read().const(effects)

  const { reindexBlockchain, reindexChainstate, enableIpc } = store

  // Tor address representation changes do not restart Bitcoin.
  const torSocksPort = await utils.Watchable.combine(
    effects,
    [
      sdk.host.getBridgeAddress(effects, {
        packageId: 'tor',
        hostId: socksHostId,
        internalPort: socksPort,
        fallbackPort: socksPort,
      }),
    ],
    ([address]) => new URL(`socks5://${address}`).port,
  ).const()
  // btc-rpc-proxy rejects hostnames in tor_proxy.
  const torSocks = `${await sdk.getOsIp(effects)}:${torSocksPort}`

  // track Tor install/run state dynamically for the health check (no restart)
  let torInstalled = false
  let torRunning = false
  sdk.getStatus(effects, { packageId: 'tor' }).onChange((status) => {
    torInstalled = status !== null
    torRunning = status?.desired.main === 'running'
    return { cancel: false }
  })

  // The StartOS Tor service owns the onion address and forwards inbound peers.
  const bitcoinArgs: string[] = [`-onion=${torSocks}`, '-listenonion=0']

  if (enableIpc) {
    bitcoinArgs.push(`-ipcbind=${ipcSocketPath}`)
  }

  // A chainstate-only rebuild queued before pruning was enabled is dropped.
  const rebuildingChainstate =
    !reindexBlockchain && reindexChainstate && !bitcoinConf.prune
  if (reindexBlockchain || rebuildingChainstate) {
    bitcoinArgs.push(reindexBlockchain ? '-reindex' : '-reindex-chainstate')
    // A sync completing after the request was queued can have set this again.
    store.fullySynced = false
  }
  if (reindexBlockchain || reindexChainstate) {
    await storeJson.merge(effects, {
      reindexBlockchain: false,
      reindexChainstate: false,
      fullySynced: store.fullySynced,
    })
  }

  // A critical task blocks startup until the user runs the reindex.
  const raiseReindexTask = (kind: FatalErrorKind) => {
    // Only a chainstate rebuild this service requested gets a task.
    if (kind === 'pruned-chainstate' && !rebuildingChainstate) return
    const reason = i18n(reindexReasons[kind])
    const task =
      kind === 'chainstate' && !bitcoinConf.prune
        ? sdk.action.createOwnTask(
            effects,
            reindexChainstateAction,
            'critical',
            {
              reason,
              replayId: reindexChainstateTaskId,
            },
          )
        : sdk.action.createOwnTask(
            effects,
            reindexBlockchainAction,
            'critical',
            {
              reason,
            },
          )
    task.catch((e) => console.error('Could not create the reindex task:', e))
  }

  const bitcoindSub = await sdk.SubContainer.eager(
    effects,
    { imageId: 'bitcoind' },
    bitcoinMounts,
    'bitcoind-sub',
  )

  const rpcCookiePath = `${rootDir}/${rpccookiefile}`
  const publish = async (name: string, data: string, mode?: number) => {
    const path = sdk.volumes[rpcVolumeId].subpath(name)
    await writeFile(`${path}.tmp`, data, { mode })
    await rename(`${path}.tmp`, path)
  }

  for (const path of [
    `${bitcoindSub.rootfs}${rpcCookiePath}`,
    sdk.volumes[rpcVolumeId].subpath(rpcCookieName),
  ]) {
    await rm(path, { force: true, recursive: true })
  }

  /**
   * One read-only bitcoin-cli call for the health checks below, parsed. Every
   * outcome is a value: a node not answering yet reads as `starting` (carrying
   * its warmup step where it gave one), and a call that cannot be run or whose
   * reply cannot be parsed reads as `failure`, neither being a state bitcoind
   * reaches while it is running normally. `exec` rather than `execFail`
   * because a non-zero exit is the expected signal here, not an error.
   */
  const probe = async <T>(
    signal: AbortSignal,
    ...cmd: string[]
  ): Promise<{ value: T } | { health: healthFns.HealthCheckResult }> => {
    try {
      const res = await bitcoindSub.exec(
        [...bitcoinCliArgs(), '-rpcconnect=127.0.0.1', ...cmd],
        { abort: signal },
      )
      if (
        res.exitCode !== 0 ||
        typeof res.stdout !== 'string' ||
        res.stdout === ''
      ) {
        return { health: startingResult(res) }
      }
      return { value: JSON.parse(res.stdout) as T }
    } catch (e) {
      return {
        health: {
          result: 'failure' as const,
          message: i18n('Could not read ${cmd} from Bitcoin: ${error}', {
            cmd: cmd[0],
            error: String(e),
          }),
        },
      }
    }
  }

  /**
   * ======================== Daemons ========================
   *
   * Unconditional daemons are chained synchronously on baseDaemons.
   * i2pd's factory is async and returns null to skip; the proxy's is async
   * for its config write. Type assertions (as [...]) are needed because
   * async factories weaken TypeScript's contextual typing.
   */

  const i2pEnabled = !!bitcoinConf.raw?.i2psam
  const externalip = bitcoinConf.raw?.externalip
  const onlynetList = [bitcoinConf.onlynet ?? []].flat()
  const onlynetActive = onlynetList.length > 0
  const excludedByOnlynetResult = () => ({
    result: 'disabled' as const,
    message: i18n('Excluded by onlynet'),
  })

  const runI2pd = i2pEnabled && (!onlynetActive || onlynetList.includes('i2p'))

  const i2pdSub = runI2pd
    ? await sdk.SubContainer.eager(
        effects,
        { imageId: 'i2pd' },
        sdk.Mounts.of().mountVolume({
          volume: sdk.volumes.i2pd,
          mountpoint: '/home/i2pd',
          subpath: null,
          readonly: false,
          type: 'directory',
        }),
        'i2pd-sub',
      )
    : null

  // ---- Build daemon chain step by step ----

  const base = sdk.Daemons.of(effects)
    .addOneshot('nocow', {
      subcontainer: bitcoindSub,
      exec: {
        command: [
          'sh',
          '-c',
          `rm -f ${ipcSocketFile}; find ${rootDir} \\( -type d -o -type f \\) -exec chattr +C {} +`,
        ],
      },
      requires: [],
    })
    .addOneshot('clean-chainstate-old', {
      subcontainer: null,
      exec: {
        fn: async () => {
          await cleanOldChainstates(sdk.volumes.main.path)
          return null
        },
      },
      requires: [],
    })

  const withBitcoind = await base
    .addDaemon('bitcoind', {
      subcontainer: bitcoindSub,
      exec: {
        command: [
          enableIpc ? '/opt/bitcoin/libexec/bitcoin-node' : 'bitcoind',
          ...bitcoinArgs,
        ],
        // One arena slows block validation, so a sync or reindex runs without it.
        env: store.fullySynced ? { MALLOC_ARENA_MAX: '1' } : undefined,
        sigtermTimeout: 300_000,
        onStderr: watchFatalErrors(process.stderr, raiseReindexTask),
      },
      ready: {
        display: 'RPC',
        fn: async () => {
          try {
            await access(`${bitcoindSub.rootfs}${rpcCookiePath}`)
          } catch {
            console.log('Waiting for cookie to be created')
            return {
              message: i18n('The Bitcoin RPC Interface is not ready'),
              result: 'starting',
            }
          }

          return sdk.healthCheck.checkPortListening(effects, rpcPortLocal, {
            successMessage: i18n('The Bitcoin RPC Interface is ready'),
            errorMessage: i18n('The Bitcoin RPC Interface is not ready'),
          })
        },
      },
      requires: ['nocow', 'clean-chainstate-old'],
    })
    // Onion peers reach bitcoind from 127.0.0.1, the one source Core never discourages as a whole.
    .addDaemon('onion-relay', {
      subcontainer: bitcoindSub,
      exec: {
        // tini -g signals socat's whole process group, so per-connection children exit with it.
        command: [
          'tini',
          '-s',
          '-g',
          '--',
          'socat',
          `TCP-LISTEN:${peerPortOnion},fork,reuseaddr`,
          `TCP:127.0.0.1:${peerPortOnionLoopback}`,
        ],
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, peerPortOnion, {
            successMessage: 'Onion relay is listening',
            errorMessage: 'Onion relay is not listening',
          }),
      },
      requires: [],
    })
    .addOneshot('publish-rpc', {
      subcontainer: null,
      exec: {
        fn: async () => {
          await publish(
            rpcCookieName,
            await readFile(`${bitcoindSub.rootfs}${rpcCookiePath}`, 'utf8'),
            0o600,
          )
          await publish(rpcPruneName, String(bitcoinConf.prune ?? 0))
          return null
        },
      },
      requires: ['bitcoind'],
    })
    .addHealthCheck('sync-progress', {
      ready: {
        display: i18n('Blockchain Sync'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 5_000,
          failure: 5_000,
        }),
        fn: async (signal) => {
          const res = await probe<GetBlockchainInfo>(
            signal,
            'getblockchaininfo',
          )
          if ('health' in res) return res.health

          const info = res.value
          const syncing = {
            message: i18n('Syncing blocks...${percentage}%', {
              percentage: (info.verificationprogress * 100).toFixed(2),
            }),
            result: 'loading' as const,
          }
          const synced = {
            message: i18n('Bitcoin is fully synced'),
            result: 'success' as const,
          }

          if (!info.initialblockdownload) {
            const behind = info.headers - info.blocks
            // A new block's header lands a moment before the block connects.
            if (behind < 2) return synced
            return {
              result: 'loading' as const,
              message: i18n('Catching up: ${count} blocks behind', {
                count: behind,
              }),
            }
          }

          // At genesis nothing sits above the tip to find yet either, and
          // verificationprogress is still 0 — the header chain is the only
          // thing moving.
          if (info.blocks === 0)
            return {
              result: 'loading' as const,
              message: info.headers
                ? i18n('Syncing block headers: ${count}', {
                    count: info.headers,
                  })
                : i18n('Syncing block headers…'),
            }

          // A tip list that cannot be read leaves `active` unset, which reads
          // as syncing — the safe direction for a progress meter.
          const tipsRes = await probe<ChainTip[]>(signal, 'getchaintips')
          const tips = 'value' in tipsRes ? tipsRes.value : []
          const active = tips.find((t) => t.status === 'active')

          return !active ||
            tips.some(
              (t) =>
                t.status !== 'active' &&
                t.status !== 'invalid' &&
                t.height > active.height,
            )
            ? syncing
            : synced
        },
      },
      requires: ['bitcoind'],
    })
    // A loaded UTXO snapshot clears initialblockdownload at the tip while the
    // blocks beneath its base are still being downloaded and validated.
    .addHealthCheck('background-validation', {
      ready: {
        display: i18n('Background Validation'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 5_000,
          failure: 5_000,
        }),
        fn: async (signal) => {
          const res = await probe<GetChainstates>(signal, 'getchainstates')
          if ('health' in res) return res.health

          const { chainstates } = res.value
          const snapshot = chainstates.find(
            (c) => c.snapshot_blockhash && !c.validated,
          )
          if (!snapshot?.snapshot_blockhash)
            return {
              result: 'success' as const,
              message: i18n('Every block is validated'),
            }

          const baseRes = await probe<{ height: number }>(
            signal,
            'getblockheader',
            snapshot.snapshot_blockhash,
          )
          if ('health' in baseRes) return baseRes.health

          const background = chainstates.find((c) => !c.snapshot_blockhash)
          return {
            result: 'loading' as const,
            message: i18n('Validating historical blocks: ${percentage}%', {
              percentage: (
                ((background?.blocks ?? 0) / baseRes.value.height) *
                100
              ).toFixed(2),
            }),
          }
        },
      },
      requires: ['bitcoind'],
    })
    .addOneshot('synced-true', {
      subcontainer: null,
      exec: {
        fn: async () => {
          if (!store.fullySynced) {
            await sdk.notification.create(effects, {
              level: 'success',
              title: i18n('Sync Complete'),
              message: i18n('The blockchain is fully synced.'),
            })
            await storeJson.merge(effects, {
              fullySynced: true,
              snapshotInUse: false,
            })
            // Keep the in-memory guard in sync so a sync-progress dip and
            // recovery within this run doesn't re-fire the notification.
            store.fullySynced = true
            // Reduce dbcache and dbbatchsize after initial sync to free RAM
            await bitcoinConfFile.merge(effects, {
              dbcache: undefined,
              dbbatchsize: undefined,
            })
          }

          return null
        },
      },
      requires: ['sync-progress', 'background-validation'],
    })
    /**
     * Secondary indexes are built by a background thread that sync-progress
     * cannot see: enabling one on an already-synced node starts a backfill
     * from genesis, during which the RPCs it serves (getrawtransaction,
     * getblockfilter, gettxoutsetinfo) answer for only part of the chain.
     */
    .addHealthCheck('index-sync', {
      ready: {
        display: i18n('Index Sync'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 5_000,
          failure: 5_000,
        }),
        fn: async (signal) => {
          // Keyed by bitcoind's own name for each index; only the enabled
          // ones are listed, so an empty object means none are.
          const res = await probe<
            Record<string, { synced: boolean; best_block_height: number }>
          >(signal, 'getindexinfo')
          if ('health' in res) return res.health

          const entries = Object.entries(res.value)

          if (!entries.length)
            return {
              result: 'disabled' as const,
              message: i18n('No indexes are enabled'),
            }

          // Report the furthest behind; as each finishes the next takes over.
          const behind = entries
            .filter(([, index]) => !index.synced)
            .sort((a, b) => a[1].best_block_height - b[1].best_block_height)[0]

          if (!behind)
            return {
              result: 'success' as const,
              message: i18n('All enabled indexes are up to date'),
            }

          const tipRes = await probe<GetBlockchainInfo>(
            signal,
            'getblockchaininfo',
          )
          if ('health' in tipRes) return tipRes.health

          const tip = tipRes.value.blocks

          return {
            result: 'loading' as const,
            message: i18n('Building ${index}: ${percentage}%', {
              index: indexLabel(behind[0]),
              percentage: (tip
                ? (behind[1].best_block_height / tip) * 100
                : 0
              ).toFixed(2),
            }),
          }
        },
      },
      requires: ['bitcoind'],
    })
    .addHealthCheck('peers', {
      ready: {
        display: i18n('Peers'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 5_000,
          failure: 5_000,
        }),
        gracePeriod: 5 * 60 * 1000,
        fn: async (signal) => {
          const res = await probe<GetNetworkInfo>(signal, 'getnetworkinfo')
          if ('health' in res) return res.health

          const { networkactive, connections_in, connections_out } = res.value

          if (!networkactive)
            return {
              result: 'disabled' as const,
              message: i18n('Peer-to-peer networking is turned off'),
            }

          if (!connections_out) {
            if (!expectsOutboundPeers(bitcoinConf)) {
              return {
                result: 'disabled' as const,
                message: i18n(
                  'No outbound peers configured (inbound: ${inbound})',
                  { inbound: connections_in },
                ),
              }
            }
            return {
              result: 'failure' as const,
              message: i18n('No outbound peers (inbound: ${inbound})', {
                inbound: connections_in,
              }),
            }
          }

          return {
            result: 'success' as const,
            message: i18n('Outbound: ${outbound}, inbound: ${inbound}', {
              outbound: connections_out,
              inbound: connections_in,
            }),
          }
        },
      },
      requires: ['bitcoind'],
    })
    // I2P daemon (conditional)
    .addDaemon('i2pd', async () => {
      if (!i2pdSub) return null
      if (!i2pdConf) throw new Error('No i2pd.conf')
      const control = i2pdConf.i2pcontrol
      const getRouterInfo = i2pControlRouterInfo(control)
      const starting = {
        result: 'starting' as const,
        message: i18n('Starting the I2P router'),
      }

      // Entrypoint runs `ln -s` for certificates, which fails on restarts
      // when the symlink persists on the volume
      await i2pdSub.execFail(['rm', '-rf', '/home/i2pd/data/certificates'], {
        user: 'root',
      })
      // i2pd warns on every start if the client-tunnels file is absent; we
      // ship no client tunnels, so seed an empty one (chown below owns it)
      await i2pdSub.execFail(['touch', '/home/i2pd/data/tunnels.conf'], {
        user: 'root',
      })
      // Fix volume ownership for the non-root i2pd user
      await i2pdSub.execFail(['chown', '-R', 'i2pd', '/home/i2pd'], {
        user: 'root',
      })

      // One line per start so a support reader can tell the filter is
      // engaged, and how big the drop list was, without reading source.
      console.info(
        `i2pd log filter active: ${CHURN_FAMILY_COUNT} known-weather families`,
      )

      return {
        subcontainer: i2pdSub,
        exec: {
          command: sdk.useEntrypoint(),
          // Drop the router's known network-weather lines and prefix what
          // remains `[i2pd]` (see i2pdLogFilter.ts). Both callbacks or
          // neither: supplying either one switches the child's stdio to
          // pipes — all three streams, stdin included — and a pipe nothing
          // reads blocks i2pd once 64 KiB backs up.
          onStdout: i2pdLogFilter(process.stdout),
          onStderr: i2pdLogFilter(process.stderr),
        },
        ready: {
          display: 'I2P',
          gracePeriod: 5 * 60 * 1000,
          fn: async (signal) => {
            if (!control.enabled) {
              return {
                result: 'disabled' as const,
                message: i18n('I2PControl is disabled'),
              }
            }
            try {
              const info = await getRouterInfo(signal)
              const knownPeers = info?.['i2p.router.netdb.knownpeers']
              const activePeers = info?.['i2p.router.netdb.activepeers']
              const error = [
                info?.['i2p.router.net.error'],
                info?.['i2p.router.net.error.v6'],
              ].find(
                (code) => code !== undefined && i2pRouterFailures.has(code),
              )

              if (error !== undefined) {
                return {
                  result: 'failure' as const,
                  message: i18n('The I2P router reported error ${code}', {
                    code: String(error),
                  }),
                }
              }

              if (
                typeof knownPeers !== 'number' ||
                typeof activePeers !== 'number'
              ) {
                return starting
              }

              if (knownPeers <= 1) {
                return {
                  result: 'failure' as const,
                  message: i18n(
                    'No peers found. The router could not reach a reseed server, which usually means this server cannot resolve DNS. Check System > DNS Servers.',
                  ),
                }
              }

              if (activePeers === 0) {
                return {
                  result: 'starting' as const,
                  message: i18n('Building the network database'),
                }
              }

              return {
                result: 'success' as const,
                message:
                  bitcoinConf.raw?.i2pacceptincoming !== false
                    ? i18n('Inbound and outbound connections')
                    : i18n('Outbound connections only'),
              }
            } catch {
              return starting
            }
          },
        },
        requires: [],
      }
    })

  const withI2p = runI2pd
    ? withBitcoind
    : withBitcoind.addHealthCheck('i2p', {
        ready: {
          display: 'I2P',
          fn: () =>
            i2pEnabled
              ? excludedByOnlynetResult()
              : {
                  result: 'disabled' as const,
                  message: i18n('I2P is disabled'),
                },
        },
        requires: [],
      })

  const withTor = withI2p.addHealthCheck('tor', {
    ready: {
      display: 'Tor',
      fn: () => {
        if (!torInstalled) {
          return { result: 'disabled', message: i18n('Tor is not installed') }
        }
        if (!torRunning) {
          return { result: 'disabled', message: i18n('Tor is not running') }
        }
        if (onlynetActive && !onlynetList.includes('onion')) {
          return excludedByOnlynetResult()
        }
        return {
          result: 'success',
          message: externalip?.some((ip) => ip?.includes('.onion'))
            ? i18n('Inbound and outbound connections')
            : i18n('Outbound only. Add an onion address to enable inbound.'),
        }
      },
    },
    requires: [],
  })

  const withClearnet = withTor.addHealthCheck('clearnet', {
    ready: {
      display: 'Clearnet',
      fn: () => {
        if (
          onlynetActive &&
          !onlynetList.includes('ipv4') &&
          !onlynetList.includes('ipv6')
        ) {
          return excludedByOnlynetResult()
        }
        return {
          result: 'success',
          message: externalip?.some((ip) => ip && !ip.includes('.onion'))
            ? i18n('Inbound and outbound connections')
            : i18n('Outbound only. Publish an IP address to enable inbound.'),
        }
      },
    },
    requires: [],
  })

  // The proxy fronts the exported RPC port on every node: it answers JSON-RPC
  // only, which keeps bitcoind's unauthenticated REST off the LAN and Tor.
  return withClearnet.addDaemon('proxy', async () => {
    const subcontainer = await sdk.SubContainer.eager(
      effects,
      { imageId: 'proxy' },
      bitcoinMounts,
      'proxy-sub',
    )

    await writeFile(
      `${subcontainer.rootfs}/config.toml`,
      TOML.stringify({
        bitcoind_address: '127.0.0.1',
        bitcoind_port: rpcPortLocal,
        bind_address: '0.0.0.0',
        bind_port: rpcPort,
        cookie_file: rpcCookiePath,
        tor_proxy: torSocks,
        tor_only: onlynetList.length === 1 && onlynetList[0] === 'onion',
        // Users derived from the two passthrough sources carry no explicit
        // fetch_blocks, so this global switch is what grants them on-demand
        // fetching of pruned blocks over p2p. Off, the proxy forwards every
        // getblock straight to bitcoind; on, it re-renders verbosity 1 itself.
        default_fetch_blocks: !!bitcoinConf.prune,
        // Unset, the proxy asks every eligible peer for the same block at once
        // and keeps the first valid answer — N copies of every fetch.
        max_peer_concurrency: 3,
        block_cache_size_mib: 64,
        // Peers reachable only over I2P need i2pd's SOCKS proxy; the fetcher
        // reaches clearnet and .onion peers on its own.
        ...(runI2pd && i2pdConf?.socksproxy.enabled
          ? { i2p_proxy: `127.0.0.1:${i2pdConf.socksproxy.port}` }
          : {}),
        passthrough_rpcauth: `${rootDir}/bitcoin.conf`,
        passthrough_rpccookie: rpcCookiePath,
      }),
    )

    return {
      subcontainer,
      exec: {
        // The verbosity counter starts at Critical, a level the proxy has no
        // call sites for, so unraised it cannot report a failure at all.
        command: [
          '/usr/bin/btc_rpc_proxy',
          '--conf',
          '/config.toml',
          '-vv',
        ] as [string, ...string[]],
      },
      ready: {
        display: i18n('RPC Proxy'),
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, rpcPort, {
            successMessage: i18n('The Bitcoin RPC Proxy is ready'),
            errorMessage: i18n('The Bitcoin RPC Proxy is not ready'),
          }),
      },
      requires: ['bitcoind' as const],
    }
  })
})
