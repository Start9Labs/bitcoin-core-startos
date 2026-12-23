import { FileHelper, T, utils, z } from '@start9labs/start-sdk'
import { statfs } from 'fs/promises'
import { totalmem } from 'os'
import { isDeepStrictEqual } from 'util'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  i2PSamAddress,
  peerPortInternal,
  peerPortLocal,
  peerPortOnionLoopback,
  rpcallowip,
  rpcbind,
  rpccookiefile,
  zmqBundle,
} from '../utils'
import {
  appendCoreConfigValue,
  bitcoinConfLines,
  coreConfigBoolean,
  coreConfigInteger,
  coreConfigOption,
  type CoreConfigValue,
} from './bitcoinConfSyntax'

// INI coercion helpers: INI parsing returns strings, with duplicate keys producing arrays.
// Each uses .catch(undefined) to match the old optional(t) = t.optional().onMismatch(undefined)

const iniString = z
  .union([z.array(z.string()).transform((a) => a.at(-1)!), z.string()])
  .optional()
  .catch(undefined)

const iniStringArray = z
  .union([z.array(z.string()), z.string().transform((s) => [s])])
  .optional()
  .catch(undefined)

const iniNumeric = (parse: (value: string) => number) =>
  z
    .union([
      z.string().transform(parse),
      // Core reads a double negation as 1. A negation reads as unset.
      z.literal(true).transform(Number),
      z.number(),
    ])
    .pipe(z.number())
    .optional()
    .catch(undefined)

const iniNumber = iniNumeric(Number)
const iniInteger = iniNumeric(coreConfigInteger)

const iniBoolean = z
  .union([
    z.string().transform(coreConfigBoolean),
    z.number().transform((n) => !!n),
    z.boolean(),
  ])
  .optional()
  .catch(undefined)

export const minPrune = 550
// Upstream's 16 lets one dependent's idle keep-alive connections lock out every other RPC client.
export const defaultRpcMaxConnections = 64
// Peer-local dependents must retain eviction capacity under Core's 50% relay quota.
export const minConnections = 53
const archivalPrune = 0
const manualPrune = 1

const coreScalarShape = {
  persistmempool: iniBoolean,
  datacarrier: iniBoolean,
  permitbaremultisig: iniBoolean,
  v2transport: iniBoolean,
  privatebroadcast: iniBoolean,
  blocksonly: iniBoolean,
  i2pacceptincoming: iniBoolean,
  disablewallet: iniBoolean,
  avoidpartialspends: iniBoolean,
  coinstatsindex: iniBoolean,
  txindex: iniBoolean,
  peerbloomfilters: iniBoolean,
  blockfilterindex: z
    .union([
      z.literal('basic'),
      z.enum(['', '1', '0']).transform((value) => value !== '0'),
      z.literal([0, 1]).transform(Boolean),
      z.boolean(),
    ])
    .optional()
    .catch(undefined),
  peerblockfilters: iniBoolean,
  natpmp: iniBoolean,
  rpcservertimeout: iniInteger,
  rpcthreads: iniInteger,
  rpcworkqueue: iniInteger,
  rpcmaxconnections: iniInteger,
  maxmempool: iniInteger,
  mempoolexpiry: iniInteger,
  datacarriersize: iniInteger,
  minrelaytxfee: iniNumber,
  bytespersigop: iniInteger,
  discardfee: iniNumber,
  dbcache: iniInteger,
  dbbatchsize: iniInteger,
  blockreconstructionextratxn: iniInteger,
  blockreservedweight: iniInteger,
  maxuploadtarget: z.union([z.string().regex(/^\d+[kKmMgGtT]$/), iniNumber]),
  maxconnections: iniInteger.transform((v) =>
    v !== undefined && v < minConnections ? minConnections : v,
  ),
  // An archival prefill preserves a negation’s include precedence.
  prune: iniInteger.transform((v = archivalPrune) =>
    v > manualPrune && v < minPrune ? minPrune : v,
  ),
}

const validNets = ['ipv4', 'ipv6', 'onion', 'i2p'] as const
const onlyNetOption = z.enum(validNets)
type ValidNets = z.infer<typeof onlyNetOption>

export const shape = z.looseObject({
  // RPC enforced
  rpcbind: z.literal(rpcbind).catch(rpcbind),
  rpcallowip: z.literal(rpcallowip).catch(rpcallowip),
  rpcuser: z.undefined().optional().catch(undefined),
  rpcpassword: z.undefined().optional().catch(undefined),
  rpccookiefile: z.literal(rpccookiefile).catch(rpccookiefile),
  rest: z.literal(true).catch(true),
  // Peers enforced
  listen: z.literal(true).catch(true),
  // On, Core announces the IP its peers see with the container's 58333 instead of the host's 8333.
  discover: z.literal(false).catch(false),
  bind: z
    .tuple([
      z.literal(`0.0.0.0:${peerPortInternal}`),
      z.literal(`[::]:${peerPortInternal}`),
      z.literal(`127.0.0.1:${peerPortOnionLoopback}=onion`),
    ])
    .catch([
      `0.0.0.0:${peerPortInternal}`,
      `[::]:${peerPortInternal}`,
      `127.0.0.1:${peerPortOnionLoopback}=onion`,
    ]),
  whitebind: z
    .literal(`0.0.0.0:${peerPortLocal}`)
    .catch(`0.0.0.0:${peerPortLocal}`),
  // Mempool enforced
  mempoolfullrbf: z.undefined().optional().catch(undefined),

  // RPC
  rpcauth: iniStringArray,

  // Peers
  // Deliberately not onlyNetOption: there is no safe default for this field,
  // so a value the enum does not know is kept rather than caught away. The
  // catch would delete the whole restriction and put the node on clearnet.
  onlynet: iniStringArray.transform((nets) =>
    nets?.map((net) => onlyNetOption.safeParse(net.toLowerCase()).data ?? net),
  ),
  externalip: iniStringArray,
  whitelist: iniStringArray,
  connect: iniStringArray,
  noconnect: z.enum(['0', '1']).optional().catch(undefined),
  addnode: iniStringArray,
  i2psam: z.literal(i2PSamAddress).optional().catch(undefined),

  // ZMQ
  zmqpubrawblock: iniString,
  zmqpubhashblock: iniString,
  zmqpubrawtx: iniString,
  zmqpubhashtx: iniString,
  zmqpubsequence: iniString,

  // Performance Tuning
  assumevalid: iniString,

  // Other
  blocknotify: iniString.transform((value) => value || undefined),
  // Must-be-absent: this build logs "Ignoring unknown configuration value" for it on every start.
  consensusrules: z.undefined().optional().catch(undefined),
  ...coreScalarShape,
})

const decimalFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumSignificantDigits: 21,
})

function stringifyPrimitives(a: unknown): any {
  if (a && typeof a === 'object') {
    if (Array.isArray(a)) {
      return a.map(stringifyPrimitives)
    }
    return Object.fromEntries(
      Object.entries(a).map(([k, v]) => [k, stringifyPrimitives(v)]),
    )
  } else if (typeof a === 'boolean') {
    return a ? 1 : 0
  } else if (typeof a === 'number' && String(a).includes('e')) {
    // The node rejects amounts written in exponent notation.
    return decimalFormat.format(a)
  }
  return a
}

const { InputSpec, Value, Variants, List } = sdk

// Form bounds restrict edits, not values already in bitcoin.conf.
const configNumber = (spec: Parameters<typeof Value.number<false>>[0]) =>
  Value.dynamicNumber(() => spec)

export const diskUsage = utils.once(async () => {
  const { blocks, bsize } = await statfs('/')
  return { total: blocks * bsize }
})
export const archivalMin = 900_000_000_000

export const defaultDbcache = () =>
  Math.min(Math.floor((totalmem() * 0.25) / (1024 * 1024)), 5_120)

export const defaultDbbatchsize = () =>
  Math.min(Math.max(Math.floor(totalmem() / 256), 16_777_216), 33_554_432)

const confValuePattern = {
  regex: '^[^#\\r\\n]*$',
  description: i18n('Must be a single line and cannot contain #'),
}

export const fullConfigSpec = sdk.InputSpec.of({
  raw: Value.hidden(shape),
  persistmempool: Value.triState({
    name: i18n('Persist Mempool'),
    description: i18n('Save the mempool on shutdown and load on restart.'),
    default: null,
    footnote: `${i18n('Default')}: true`,
  }),
  maxmempool: configNumber({
    name: i18n('Max Mempool Size'),
    description: i18n('Keep the transaction memory pool below this size.'),
    required: false,
    default: null,
    min: 1,
    integer: true,
    units: 'MiB',
    footnote: `${i18n('Default')}: 300 MiB`,
  }),
  mempoolexpiry: configNumber({
    name: i18n('Mempool Expiration'),
    description: i18n(
      'Do not keep transactions in the mempool longer than this many hours.',
    ),
    required: false,
    default: null,
    min: 1,
    integer: true,
    units: i18n('Hr'),
    footnote: `${i18n('Default')}: 336 Hr`,
  }),
  permitbaremultisig: Value.triState({
    name: i18n('Permit Bare Multisig'),
    description: i18n('Relay non-P2SH multisig transactions'),
    default: null,
    footnote: `${i18n('Default')}: true`,
  }),
  datacarrier: Value.triState({
    name: i18n('Relay OP_RETURN Transactions'),
    description: i18n('Relay transactions with OP_RETURN outputs'),
    default: null,
    footnote: `${i18n('Default')}: true`,
  }),
  datacarriersize: configNumber({
    name: i18n('Max OP_RETURN Size'),
    description: i18n('Maximum size of data in OP_RETURN outputs to relay'),
    required: false,
    default: null,
    min: 0,
    max: 100_000,
    integer: true,
    units: i18n('bytes'),
    footnote: `${i18n('Default')}: 100000 bytes`,
  }),
  minrelaytxfee: configNumber({
    name: i18n('Min Transaction Relay Fee'),
    description: i18n(
      'Fee rates (in BTC/kvB) smaller than this are considered zero fee for relaying, mining and transaction creation',
    ),
    required: false,
    default: null,
    min: 0,
    integer: false,
    units: 'BTC/kvB',
    footnote: `${i18n('Default')}: 0.000001 BTC/kvB`,
  }),
  bytespersigop: configNumber({
    name: i18n('Bytes Per Sigop'),
    description: i18n(
      'Equivalent bytes per sigop in transactions for relay and mining',
    ),
    required: false,
    default: null,
    min: 0,
    integer: true,
    units: i18n('bytes'),
    footnote: `${i18n('Default')}: 20 bytes`,
  }),
  zmqEnabled: Value.triState({
    name: i18n('ZeroMQ Enabled'),
    description: i18n(
      'The ZeroMQ interface is useful for some applications which might require data related to block and transaction events from Bitcoin Core. For example, LND requires ZeroMQ be enabled for LND to get the latest block data',
    ),
    default: true,
    footnote: `${i18n('Default')}: false`,
  }),
  txindex: Value.dynamicTriState(async ({ effects }) => {
    const disk = await diskUsage()
    return {
      name: i18n('Transaction Index'),
      default: null,
      description: i18n(
        'By enabling Transaction Index (txindex) Bitcoin Core will build a complete transaction index. This allows Bitcoin Core to access any transaction with commands like getrawtransaction.',
      ),
      footnote: `${i18n('Default')}: false`,
      disabled:
        disk.total < archivalMin ? i18n('Not enough disk space') : false,
    }
  }),
  blocknotify: Value.text({
    name: i18n('Block Notify'),
    required: false,
    default: null,
    description: i18n(
      'A shell command Bitcoin runs inside its container each time the best block changes. %s in the command is replaced by the block hash.',
    ),
    patterns: [confValuePattern],
  }),
  blockreservedweight: configNumber({
    name: i18n('Block Reserved Weight'),
    description: i18n(
      'Block weight that block templates leave free for the coinbase transaction. Mining software that builds a large coinbase, such as a pool paying many outputs, needs more than the default.',
    ),
    required: false,
    default: null,
    min: 2_000,
    max: 4_000_000,
    integer: true,
    units: 'WU',
    footnote: `${i18n('Default')}: 8000 WU`,
  }),
  blockreconstructionextratxn: configNumber({
    name: i18n('Block Reconstruction Extra TXN'),
    description: i18n(
      'Extra transactions to keep in memory for compact block reconstructions',
    ),
    required: false,
    default: null,
    min: 0,
    integer: true,
    footnote: `${i18n('Default')}: 100`,
  }),
  coinstatsindex: Value.triState({
    name: i18n('Coinstats Index'),
    description: i18n(
      'Enabling Coinstats Index reduces the time for the gettxoutsetinfo RPC to complete at the cost of using additional disk space',
    ),
    default: null,
    footnote: `${i18n('Default')}: false`,
  }),
  wallet: Value.object(
    { name: i18n('Wallet'), description: i18n('Wallet Settings') },
    InputSpec.of({
      enable: Value.triState({
        name: i18n('Enable Wallet'),
        description: i18n('Load the wallet and enable wallet RPC calls.'),
        default: null,
        footnote: `${i18n('Default')}: true`,
      }),
      avoidpartialspends: Value.triState({
        name: i18n('Avoid Partial Spends'),
        description: i18n(
          'Group outputs by address, selecting all or none, instead of selecting on a per-output basis. This improves privacy at the expense of higher transaction fees.',
        ),
        default: null,
        footnote: `${i18n('Default')}: false`,
      }),
      discardfee: configNumber({
        name: i18n('Discard Change Tolerance'),
        description: i18n(
          'The fee rate (in BTC/kB) that indicates your tolerance for discarding change by adding it to the fee.',
        ),
        required: false,
        default: null,
        min: 0,
        max: 0.01,
        integer: false,
        units: i18n('BTC/kB'),
        footnote: `${i18n('Default')}: 0.0001 BTC/kB`,
      }),
    }),
  ),
  prune: Value.dynamicNumber(async ({ effects }) => {
    const disk = await diskUsage()
    const smallDisk = disk.total < archivalMin

    return {
      name: i18n('Pruning'),
      description: i18n(
        'Set the maximum size of the blockchain to store on disk. On larger disks, 0 keeps all blocks and 1 enables manual pruning via RPC.',
      ),
      warning: i18n(
        'If your node is already pruned increasing this value will require re-syncing your node. Switching from a full archival node to pruned will disable txindex (if enabled)',
      ),
      placeholder: null,
      // Configuration actions must not disable pruning on small disks.
      required: smallDisk,
      default: smallDisk ? minPrune : archivalPrune,
      integer: true,
      units: 'MiB',
      min: smallDisk ? minPrune : archivalPrune,
      max: Math.floor((disk.total * 0.75) / (1024 * 1024)),
    }
  }),
  dbcache: configNumber({
    name: i18n('Database Cache'),
    description: i18n(
      'How much RAM to allocate for caching the TXO set. Higher values improve syncing performance, but may result in some re-work in the event of an ungraceful shutdown. 4-7GB is high enough to get most of the peformance benefit during IBD. Consider reducing this setting for lower resource devices (or a device with less available RAM)',
    ),
    required: false,
    default: null,
    min: 0,
    integer: true,
    units: 'MiB',
    footnote: `${i18n('Default')}: ${i18n('1024 MiB on systems with ≥ 4 GiB RAM; 450 MiB otherwise')}`,
  }),
  dbbatchsize: configNumber({
    name: i18n('Database Batch'),
    description: i18n(
      'Maximum database write batch size in bytes. Higher values will speed up the critical sections when the utxo set is written to disk from memory in big batches.',
    ),
    required: false,
    default: null,
    min: 0,
    integer: true,
    units: i18n('Bytes'),
    footnote: `${i18n('Default')}: 16777216 Bytes`,
  }),
  blockfilters: Value.object(
    {
      name: i18n('Block Filters'),
      description: i18n(
        'Settings for storing and serving compact block filters',
      ),
    },
    InputSpec.of({
      blockfilterindex: Value.triState({
        name: i18n('Compute Compact Block Filters (BIP158)'),
        description: i18n(
          "Generate Compact Block Filters during initial sync (IBD) to enable 'getblockfilter' RPC. This is useful if dependent services need block filters to efficiently scan for addresses/transactions etc.",
        ),
        default: true,
        footnote: `${i18n('Default')}: false`,
      }),
      peerblockfilters: Value.triState({
        name: i18n('Serve Compact Block Filters to Peers (BIP157)'),
        description: i18n(
          "Serve Compact Block Filters as a peer service to other nodes on the network. This is useful if you wish to connect an SPV client to your node to make it efficient to scan transactions without having to download all block data.  'Compute Compact Block Filters (BIP158)' is required.",
        ),
        default: null,
        footnote: `${i18n('Default')}: false`,
      }),
    }),
  ),
  peerbloomfilters: Value.triState({
    name: i18n('Serve Bloom Filters to Peers'),
    description: i18n(
      'Peers have the option of setting filters on each connection they make after the version handshake has completed. Bloom filters are for clients implementing SPV (Simplified Payment Verification) that want to check that block headers  connect together correctly, without needing to verify the full blockchain.  The client must trust that the transactions in the chain are in fact valid.  It is highly recommended AGAINST using for anything except Bisq integration.',
    ),
    warning: i18n(
      'This is ONLY for use with Bisq integration, please use Block Filters for all other applications.',
    ),
    default: null,
    footnote: `${i18n('Default')}: false`,
  }),
  natpmp: Value.triState({
    name: i18n('NAT-PMP'),
    description: i18n('Use PCP or NAT-PMP to map the listening port.'),
    default: null,
    footnote: `${i18n('Default')}: true`,
  }),
  maxuploadtarget: configNumber({
    name: i18n('Max Upload Target'),
    description: i18n(
      "Tries to keep outbound traffic under the given target in MiB per 24h. Limit does not apply to peers with 'download' permission or blocks created within past week. 0 = no limit.",
    ),
    required: false,
    default: null,
    min: 0,
    integer: true,
    units: 'MiB',
    footnote: `${i18n('Default')}: 0 MiB`,
  }),
  onlynet: Value.multiselect({
    name: i18n('Onlynet'),
    description: i18n(
      'Limit automatic outbound connections to the selected networks and any networks already set in bitcoin.conf that this form does not list. With no Onlynet restriction, Bitcoin can use every network it can reach. Selecting a network does not turn it on. Inbound and manual connections are not affected.',
    ),
    values: Object.fromEntries(
      validNets.map((n) => [n, n === 'onion' ? 'onion (Tor)' : n]),
    ) as Record<ValidNets, string>,
    default: [],
    footnote: i18n(
      'onion needs the Tor service. i2p needs the I2P setting enabled. Turning I2P off removes i2p from Onlynet unless it is the only configured network. In that case, change Onlynet first.',
    ),
  }),
  v2transport: Value.triState({
    name: i18n('Use V2 P2P Transport Protocol'),
    description: i18n(
      'Encrypt connections with peers that support it (BIP324), so your traffic is harder to observe. Peers without it still connect unencrypted.',
    ),
    default: null,
    footnote: `${i18n('Default')}: true`,
  }),
  privatebroadcast: Value.triState({
    name: i18n('Private Broadcast'),
    description: i18n(
      'Broadcast transactions submitted via the sendrawtransaction RPC over a separate short-lived Tor or I2P connection each, hiding the originator IP from peers and unlinking multiple transactions from the same sender. Such transactions bypass your own mempool, so they do not appear in getrawmempool. Only affects sendrawtransaction; wallet sends are unaffected.',
    ),
    default: null,
    footnote: `${i18n('Default')}: false`,
    warning: i18n(
      'Requires Tor or I2P to actually be reachable: each needs its own service, Tor or I2Pd, installed and running. While neither is reachable, transactions submitted this way are retried but never reach the network.',
    ),
  }),
  connectpeer: Value.union({
    name: i18n('Connect Peer'),
    description: i18n(
      '- Add Node: connect to these nodes in addition to the peers Bitcoin finds itself.\n- Connect: disable automatic outbound connections. Saving an existing Connect configuration keeps any hand-written addnode entries in bitcoin.conf.',
    ),
    default: 'addnode',
    variants: Variants.of({
      connect: {
        name: i18n('Connect'),
        spec: InputSpec.of({
          peers: Value.list(
            List.text(
              {
                name: i18n('Connect Nodes'),
                description: i18n('Node addresses. The list can be empty.'),
              },
              {
                patterns: [
                  {
                    regex:
                      '(^s*((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?:[0-9]{1,5}))s*$)|(^s*((?=.{1,255}$)[0-9A-Za-z](?:(?:[0-9A-Za-z]|\b-){0,61}[0-9A-Za-z])?(?:.[0-9A-Za-z](?:(?:[0-9A-Za-z]|\b-){0,61}[0-9A-Za-z])?)*.?:[0-9]{1,5})s*$)|(^s*((([0-9A-Fa-f]{1,4}:){7}([0-9A-Fa-f]{1,4}|:))|(([0-9A-Fa-f]{1,4}:){6}(:[0-9A-Fa-f]{1,4}|((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3})|:))|(([0-9A-Fa-f]{1,4}:){5}(((:[0-9A-Fa-f]{1,4}){1,2})|:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3})|:))|(([0-9A-Fa-f]{1,4}:){4}(((:[0-9A-Fa-f]{1,4}){1,3})|((:[0-9A-Fa-f]{1,4})?:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){3}(((:[0-9A-Fa-f]{1,4}){1,4})|((:[0-9A-Fa-f]{1,4}){0,2}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){2}(((:[0-9A-Fa-f]{1,4}){1,5})|((:[0-9A-Fa-f]{1,4}){0,3}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){1}(((:[0-9A-Fa-f]{1,4}){1,6})|((:[0-9A-Fa-f]{1,4}){0,4}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(:(((:[0-9A-Fa-f]{1,4}){1,7})|((:[0-9A-Fa-f]{1,4}){0,5}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:)))(%.+)?:[0-9]{1,5}s*$)',
                    description: i18n(
                      "Must be either a domain name, or an IPv4 or IPv6 address. Be sure to include the port number, but do not include protocol scheme (eg 'http://').",
                    ),
                  },
                  confValuePattern,
                ],
              },
            ),
          ),
        }),
      },
      addnode: {
        name: i18n('Add Node'),
        spec: InputSpec.of({
          peers: Value.list(
            List.text(
              {
                name: i18n('Add Nodes'),
                description: i18n(
                  'Add addresses of nodes for Bitcoin to connect with in addition to default nodes.',
                ),
              },
              {
                inputmode: 'text',
                patterns: [
                  {
                    regex:
                      '(^s*((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?).(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?:[0-9]{1,5}))s*$)|(^s*((?=.{1,255}$)[0-9A-Za-z](?:(?:[0-9A-Za-z]|\b-){0,61}[0-9A-Za-z])?(?:.[0-9A-Za-z](?:(?:[0-9A-Za-z]|\b-){0,61}[0-9A-Za-z])?)*.?:[0-9]{1,5})s*$)|(^s*((([0-9A-Fa-f]{1,4}:){7}([0-9A-Fa-f]{1,4}|:))|(([0-9A-Fa-f]{1,4}:){6}(:[0-9A-Fa-f]{1,4}|((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3})|:))|(([0-9A-Fa-f]{1,4}:){5}(((:[0-9A-Fa-f]{1,4}){1,2})|:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3})|:))|(([0-9A-Fa-f]{1,4}:){4}(((:[0-9A-Fa-f]{1,4}){1,3})|((:[0-9A-Fa-f]{1,4})?:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){3}(((:[0-9A-Fa-f]{1,4}){1,4})|((:[0-9A-Fa-f]{1,4}){0,2}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){2}(((:[0-9A-Fa-f]{1,4}){1,5})|((:[0-9A-Fa-f]{1,4}){0,3}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){1}(((:[0-9A-Fa-f]{1,4}){1,6})|((:[0-9A-Fa-f]{1,4}){0,4}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:))|(:(((:[0-9A-Fa-f]{1,4}){1,7})|((:[0-9A-Fa-f]{1,4}){0,5}:((25[0-5]|2[0-4]d|1dd|[1-9]?d)(.(25[0-5]|2[0-4]d|1dd|[1-9]?d)){3}))|:)))(%.+)?:[0-9]{1,5}s*$)',
                    description: i18n(
                      "Must be either a domain name, or an IPv4 or IPv6 address. Be sure to include the port number, but do not include protocol scheme (eg 'http://').",
                    ),
                  },
                  confValuePattern,
                ],
              },
            ),
          ),
        }),
      },
    }),
  }),
  maxconnections: configNumber({
    name: i18n('Maximum Connections'),
    description: i18n(
      'Set the maximum number of connections to maintain with peers. Bitcoin reserves 11 of these for its own outbound peers; the rest are inbound slots, shared between peers on the internet and services on this server that fetch blocks over P2P. The minimum keeps enough of them free that one of those services can still claim a slot when the rest are taken. To reduce bandwidth, prefer Max Upload Target (Other Settings), whose limit does not apply to those services, or Blocks Only (Mempool Settings).',
    ),
    default: null,
    required: false,
    min: minConnections,
    integer: true,
    footnote: `${i18n('Default')}: 200`,
  }),
  blocksonly: Value.triState({
    name: i18n('Blocks Only'),
    description: i18n(
      'Reduce bandwidth by not relaying transactions. Blocks will still be downloaded and validated normally. Disables the mempool, wallet transaction broadcasting, and fee estimation.',
    ),
    default: null,
    footnote: `${i18n('Default')}: false`,
  }),
  rpcservertimeout: configNumber({
    name: i18n('Rpc Server Timeout'),
    description: i18n(
      'Number of seconds after which an uncompleted RPC call will time out.',
    ),
    required: false,
    default: null,
    min: 5,
    max: 300,
    integer: true,
    units: i18n('seconds'),
    footnote: `${i18n('Default')}: 30 seconds`,
  }),
  rpcthreads: configNumber({
    name: i18n('Threads'),
    description: i18n(
      'Set the number of threads for handling RPC calls. You may wish to increase this if you are making lots of calls via an integration.',
    ),
    required: false,
    default: null,
    min: 4,
    max: 64,
    integer: true,
    units: i18n('Threads').toLocaleLowerCase(),
    footnote: `${i18n('Default')}: 16 threads`,
  }),
  rpcworkqueue: configNumber({
    name: i18n('Work Queue'),
    description: i18n(
      'Set the depth of the work queue to service RPC calls. Determines how long the backlog of RPC requests can get before it just rejects new ones.',
    ),
    required: false,
    default: null,
    min: 8,
    max: 256,
    integer: true,
    units: i18n('requests'),
    footnote: `${i18n('Default')}: 64 requests`,
  }),
  rpcmaxconnections: configNumber({
    name: i18n('Max RPC Connections'),
    description: i18n(
      'Set the maximum number of clients connected to the RPC and REST server at once. Services on this server that use Bitcoin, such as Electrs, each keep several connections open; once the limit is reached, every other client waits until one closes.',
    ),
    required: false,
    default: null,
    min: 16,
    max: 1024,
    integer: true,
    units: i18n('connections'),
    footnote: `${i18n('Default')}: ${defaultRpcMaxConnections}`,
  }),
})

const connectZero = '0'

const nonEmptyPeers = (peers?: (string | undefined)[]) =>
  peers?.filter((peer): peer is string => !!peer) ?? []

const connectTargets = (peers?: (string | undefined)[]) =>
  nonEmptyPeers(peers).filter((peer) => peer !== connectZero)

function fileToForm(
  input: z.infer<typeof shape>,
): T.DeepPartial<typeof fullConfigSpec._TYPE> {
  const {
    persistmempool,
    maxmempool,
    mempoolexpiry,
    permitbaremultisig,
    datacarrier,
    datacarriersize,
    minrelaytxfee,
    bytespersigop,
    zmqpubhashblock,
    zmqpubhashtx,
    zmqpubrawblock,
    zmqpubrawtx,
    zmqpubsequence,
    txindex,
    coinstatsindex,
    disablewallet,
    avoidpartialspends,
    discardfee,
    blocknotify,
    blockreservedweight,
    blockreconstructionextratxn,
    prune,
    dbcache,
    dbbatchsize,
    blockfilterindex,
    peerblockfilters,
    peerbloomfilters,
    natpmp,
    maxuploadtarget,
    onlynet,
    v2transport,
    privatebroadcast,
    maxconnections,
    blocksonly,
    rpcservertimeout,
    rpcthreads,
    rpcworkqueue,
    rpcmaxconnections,
  } = input

  const connectMode = input.connect !== undefined
  const peers = connectMode
    ? connectTargets(input.connect)
    : nonEmptyPeers(input.addnode)

  return {
    raw: input ?? {},
    persistmempool,
    maxmempool,
    mempoolexpiry,
    permitbaremultisig,
    datacarrier,
    datacarriersize,
    minrelaytxfee,
    bytespersigop,
    zmqEnabled: !!(
      zmqpubhashblock &&
      zmqpubhashtx &&
      zmqpubrawblock &&
      zmqpubrawtx &&
      zmqpubsequence
    ),
    txindex,
    coinstatsindex,
    wallet: {
      enable: disablewallet === undefined ? null : !disablewallet,
      avoidpartialspends,
      discardfee,
    },
    blocknotify,
    blockreservedweight,
    blockreconstructionextratxn,
    prune,
    dbcache: dbcache ?? null,
    dbbatchsize: dbbatchsize ?? null,
    blockfilters: {
      // Omitted prefill selects the action's default.
      blockfilterindex:
        blockfilterindex === undefined ? null : !!blockfilterindex,
      peerblockfilters,
    },
    peerbloomfilters,
    natpmp,
    maxuploadtarget:
      typeof maxuploadtarget === 'number' ? maxuploadtarget : undefined,
    onlynet: onlynet
      ? [onlynet]
          .flat()
          .filter(
            (x): x is ValidNets =>
              x !== undefined && (validNets as readonly string[]).includes(x),
          )
      : undefined,
    v2transport,
    privatebroadcast,
    connectpeer: {
      selection: connectMode ? 'connect' : 'addnode',
      value: { peers },
    },
    maxconnections,
    blocksonly,
    rpcservertimeout,
    rpcthreads,
    rpcworkqueue,
    rpcmaxconnections,
  }
}

/** Preserves unlisted networks and never widens an I2P-only restriction. */
export function reconcileOnlynet(
  {
    raw,
    onlynet,
  }: Pick<T.DeepPartial<typeof fullConfigSpec._TYPE>, 'raw' | 'onlynet'>,
  i2pEnabled: boolean,
) {
  // Networks the multiselect cannot represent — cjdns, or whatever bitcoind
  // adds next — are carried straight through from the file, since the form
  // cannot round-trip them and dropping them would shorten the restriction.
  const selected = onlynet?.filter((n): n is ValidNets => !!n) ?? []
  const unlisted = [raw?.onlynet ?? []]
    .flat()
    .filter(
      (n): n is string => !!n && !(validNets as readonly string[]).includes(n),
    )
  const networks = [...selected, ...unlisted]
  if (i2pEnabled || !selected.includes('i2p')) {
    return { onlynet: networks, keepI2p: false }
  }
  // bitcoind exits at startup on `-onlynet=i2p` with no `-i2psam`. Dropping i2p
  // settles that only while another network survives it: an empty onlynet is no
  // restriction at all, so emptying the list would put a node its owner confined
  // to I2P onto clearnet. There the SAM address is restored instead.
  const remaining = networks.filter((n) => n !== 'i2p')
  return remaining.length
    ? { onlynet: remaining, keepI2p: false }
    : { onlynet: networks, keepI2p: true }
}

function formToFile(
  input: T.DeepPartial<typeof fullConfigSpec._TYPE>,
): z.infer<typeof shape> {
  const {
    raw,
    persistmempool,
    maxmempool,
    mempoolexpiry,
    permitbaremultisig,
    datacarrier,
    datacarriersize,
    minrelaytxfee,
    bytespersigop,
    prune,
    wallet,
    txindex,
    coinstatsindex,
    peerbloomfilters,
    blockfilters,
    blocknotify,
    blockreservedweight,
    blockreconstructionextratxn,
    dbcache,
    dbbatchsize,
    natpmp,
    maxuploadtarget,
    zmqEnabled,
    v2transport,
    privatebroadcast,
    connectpeer,
    maxconnections,
    blocksonly,
    rpcservertimeout,
    rpcthreads,
    rpcworkqueue,
    rpcmaxconnections,
  } = input

  const { onlynet, keepI2p } = reconcileOnlynet(input, !!raw?.i2psam)
  const peers = nonEmptyPeers(connectpeer?.value?.peers)
  const connect = connectpeer?.selection === 'connect' ? peers : undefined
  const keepsDoubleNegative =
    raw?.noconnect === '0' &&
    isDeepStrictEqual(connect, connectTargets(raw.connect))
  // Hand-written addnode entries stay beside a Connect list the file already had.
  const addnode =
    connectpeer?.selection === 'addnode'
      ? peers
      : connect && raw?.connect !== undefined
        ? nonEmptyPeers(raw.addnode)
        : undefined

  return {
    ...raw,

    rpccookiefile,
    listen: true,
    discover: false,
    bind: [
      `0.0.0.0:${peerPortInternal}`,
      `[::]:${peerPortInternal}`,
      `127.0.0.1:${peerPortOnionLoopback}=onion`,
    ],
    whitebind: `0.0.0.0:${peerPortLocal}`,
    rpcauth: raw?.rpcauth?.filter((a) => !!a) as string[] | undefined,
    whitelist: raw?.whitelist?.filter((a) => !!a) as string[] | undefined,
    externalip: raw?.externalip?.filter((a) => !!a) as string[] | undefined,

    // Mempool
    persistmempool: persistmempool ?? undefined,
    maxmempool: maxmempool ?? undefined,
    mempoolexpiry: mempoolexpiry ?? undefined,
    permitbaremultisig: permitbaremultisig ?? undefined,
    datacarrier: datacarrier ?? undefined,
    datacarriersize: datacarriersize ?? undefined,
    minrelaytxfee: minrelaytxfee ?? undefined,
    bytespersigop: bytespersigop ?? undefined,

    // RPC
    rpcbind,
    rpcallowip,
    rest: true,

    // Wallet
    disablewallet: wallet?.enable == null ? undefined : !wallet.enable,
    avoidpartialspends: wallet?.avoidpartialspends ?? undefined,
    discardfee: wallet?.discardfee ?? undefined,

    // Other
    // Pruning requires an explicit txindex=0, not an overridable negation.
    ...(prune
      ? { txindex: false, notxindex: undefined }
      : { txindex: txindex ?? undefined }),
    coinstatsindex: coinstatsindex ?? undefined,
    peerbloomfilters: peerbloomfilters ?? undefined,
    peerblockfilters: blockfilters?.peerblockfilters ?? undefined,
    // All-types mode skips validation of later index names.
    blockfilterindex:
      blockfilters?.blockfilterindex == null
        ? undefined
        : blockfilters.blockfilterindex
          ? raw?.blockfilterindex || 'basic'
          : false,
    blocknotify: blocknotify ?? undefined,
    blockreservedweight: blockreservedweight ?? undefined,
    blockreconstructionextratxn: blockreconstructionextratxn ?? undefined,
    prune: prune ?? archivalPrune,
    dbcache: dbcache ?? undefined,
    dbbatchsize: dbbatchsize ?? undefined,
    natpmp: natpmp ?? undefined,
    // Preserve a suffixed upload target until the form supplies whole MiB.
    maxuploadtarget:
      maxuploadtarget ??
      (typeof raw?.maxuploadtarget === 'string'
        ? raw.maxuploadtarget
        : undefined),
    // ZMQ
    ...(zmqEnabled === true
      ? zmqBundle
      : zmqEnabled === false
        ? {
            zmqpubrawblock: undefined,
            zmqpubhashblock: undefined,
            zmqpubrawtx: undefined,
            zmqpubhashtx: undefined,
            zmqpubsequence: undefined,
          }
        : {}),

    // Peer
    v2transport: v2transport ?? undefined,
    privatebroadcast: privatebroadcast ?? undefined,
    onlynet: onlynet.length ? onlynet : undefined,
    i2psam: keepI2p ? i2PSamAddress : raw?.i2psam,
    connect: connect?.length ? connect : undefined,
    // Older package revisions cannot read connect=0.
    noconnect: keepsDoubleNegative
      ? '0'
      : connect?.length === 0
        ? '1'
        : undefined,
    addnode,
    maxconnections: maxconnections ?? undefined,
    blocksonly: blocksonly ?? undefined,

    // RPC
    rpcservertimeout: rpcservertimeout ?? undefined,
    rpcthreads: rpcthreads ?? undefined,
    rpcworkqueue: rpcworkqueue ?? undefined,
    rpcmaxconnections: rpcmaxconnections ?? undefined,
  }
}

// Mirrors bitcoind's parser, which keeps quotes and backslashes as written.
function fromBitcoinConf(text: string) {
  const conf: Record<string, unknown> = {}
  const sections: Record<string, Record<string, unknown>> = {}
  const settings = new Map<string, CoreConfigValue[]>()
  let entries = conf
  for (const line of bitcoinConfLines(text)) {
    if ('section' in line) {
      entries = sections[line.section] ??= {}
      continue
    }
    const { key, value } = line
    const { name, negated } = coreConfigOption(key)
    if (
      entries === conf &&
      (name === 'connect' || Object.hasOwn(coreScalarShape, name))
    ) {
      const values = settings.get(name) ?? []
      appendCoreConfigValue(values, value, negated)
      settings.set(name, values)
      continue
    }
    entries[key] = Object.hasOwn(entries, key)
      ? [entries[key], value].flat()
      : value
  }
  for (const [name, section] of Object.entries(sections)) conf[name] ??= section

  const connect = settings.get('connect')
  settings.delete('connect')
  for (const [name, values] of settings) {
    // Core reads the first scalar value after the last negation.
    conf[name] = values[0] ?? false
    if (!values.length) conf[`no${name}`] = '1'
  }
  if (connect) {
    conf.connect = connect.filter((peer) => typeof peer === 'string')
    if (connect.includes(true)) conf.noconnect = '0'
  }
  return conf
}

export function toBitcoinConf(
  conf: Record<string, unknown>,
  section?: string,
): string {
  const isSection = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v)
  let text = ''
  for (const [key, value] of Object.entries(conf))
    if (value !== undefined && !isSection(value))
      for (const v of [value].flat().map(String))
        // bitcoind reads a value only to the end of its line or its first #, so one holding either cannot be written.
        if (!/[#\r\n]/.test(v)) text += `${key}=${v}\n`
  if (section && text) text = `[${section}]\n${text}`
  for (const [key, value] of Object.entries(conf))
    if (isSection(value)) {
      const child = toBitcoinConf(value, section ? `${section}.${key}` : key)
      text += text && child ? `\n${child}` : child
    }
  return text
}

export const bitcoinConfFile = FileHelper.string(
  {
    base: sdk.volumes.main,
    subpath: '/bitcoin.conf',
  },
  fullConfigSpec.partialValidator,
  {
    onRead: (text: string) => fileToForm(shape.parse(fromBitcoinConf(text))),
    onWrite: (form) => {
      const conf = formToFile(form)
      for (const [name, schema] of Object.entries(coreScalarShape)) {
        const negated = `no${name}`
        if (conf[negated] !== '1') continue
        // A later includeconf assignment can override a negation.
        if (conf[name] === schema.parse(false)) delete conf[name]
        else delete conf[negated]
      }
      if (
        conf.rpcmaxconnections === undefined &&
        conf.norpcmaxconnections === undefined
      ) {
        conf.rpcmaxconnections = defaultRpcMaxConnections
      }
      return toBitcoinConf(stringifyPrimitives(conf))
    },
  },
)

/** Whether bitcoind should reach I2P: switched on, and not excluded by Onlynet. */
export function usesI2p({
  raw,
}: {
  raw?: { i2psam?: string; onlynet?: readonly (string | undefined)[] }
}): boolean {
  return !!raw?.i2psam && (!raw.onlynet?.length || raw.onlynet.includes('i2p'))
}

/** Whether the file holds network sections or includes, which Core reads and this package does not. */
export function hasUnmanagedSettings(raw: object): boolean {
  return Object.entries(raw).some(
    ([key, value]) =>
      value != null &&
      (key === 'includeconf' ||
        key.includes('.') ||
        (typeof value === 'object' && !Array.isArray(value))),
  )
}

/** Whether turning I2P off could break what the owner set up. */
export function reliesOnI2p(raw: Record<string, unknown>): boolean {
  return (
    [raw.onlynet].flat().includes('i2p') ||
    !!raw.privatebroadcast ||
    [raw.connect, raw.addnode, raw.seednode]
      .flat()
      .some((peer) => /\.i2p(:\d+)?$/i.test(String(peer))) ||
    hasUnmanagedSettings(raw)
  )
}
