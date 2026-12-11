import fs from 'node:fs/promises'
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path'
import {
  appendCoreConfigValue,
  coreConfigBoolean,
  coreConfigOption,
  coreConfigTrim,
  type CoreConfigValue,
} from './fileModels/bitcoinConfSyntax.ts'
import { readVerbatimIni } from './fileModels/verbatimIni.ts'

export const walletDir = 'wallets'
export const oldChainstateDir = 'chainstate.old'
const walletDbFile = 'wallet.dat'
const walletMoveMarker = '.startos-wallet-layout-pending'
const otherNetworkDirs = ['testnet3', 'testnet4', 'signet', 'regtest']

type DbKind = 'sqlite' | 'bdb'

function ignoreMissing(error: NodeJS.ErrnoException): undefined {
  if (error.code === 'ENOENT') return undefined
  throw error
}

const statIfPresent = (path: string) => fs.lstat(path).catch(ignoreMissing)

async function dbKind(path: string): Promise<DbKind | undefined> {
  const stat = await statIfPresent(path)
  if (!stat?.isFile() || stat.size < 512) return
  const file = await fs.open(path, 'r')
  try {
    const header = Buffer.alloc(72)
    const { bytesRead } = await file.read(header, 0, header.length, 0)
    if (bytesRead < header.length)
      throw new Error(`Short wallet header: ${path}`)
    if (header.toString('latin1', 0, 16) === 'SQLite format 3\0') {
      // Core uses the network's message-start bytes as its SQLite application ID.
      return header.readUInt32BE(68) === 0xf9beb4d9 ? 'sqlite' : undefined
    }
    const magic = header.readUInt32BE(12)
    if (stat.size >= 4096 && (magic === 0x00053162 || magic === 0x62310500))
      return 'bdb'
  } finally {
    await file.close()
  }
}

async function* directoryWalletFiles(
  root: string,
  dir: string,
): AsyncGenerator<string> {
  const database = join(dir, walletDbFile)
  const stat = await statIfPresent(join(root, database))
  if (stat && !stat.isDirectory()) yield database
  for (const entry of await fs.readdir(join(root, dir), {
    withFileTypes: true,
  })) {
    if (entry.isDirectory())
      yield* directoryWalletFiles(root, join(dir, entry.name))
  }
}

async function legacyWalletDatabases(root: string) {
  const databases = new Map<string, DbKind>()
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== walletDir) {
      const otherNetwork = otherNetworkDirs.includes(entry.name)
      for await (const path of directoryWalletFiles(root, entry.name)) {
        const kind = await dbKind(join(root, path))
        // BDB has no network identifier.
        if (kind === 'sqlite' || (kind === 'bdb' && !otherNetwork))
          databases.set(path, kind)
      }
    } else if (entry.isFile() && extname(entry.name) !== '.bak') {
      const kind = await dbKind(join(root, entry.name))
      if (kind && (entry.name === walletDbFile || kind === 'bdb'))
        databases.set(entry.name, kind)
    }
  }
  return databases
}

async function hasPhysicalDirectory(root: string, dir: string) {
  let path = root
  for (const segment of dir.split(sep)) {
    path = join(path, segment)
    if (!(await statIfPresent(path))?.isDirectory()) return false
  }
  return true
}

async function* filesBelow(root: string, dir: string): AsyncGenerator<string> {
  for (const entry of await fs.readdir(join(root, dir), {
    withFileTypes: true,
  })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* filesBelow(root, path)
    else if (entry.isFile() || entry.isSymbolicLink()) yield path
  }
}

// Exclusions and cleanup protect any wallet.dat, whatever its network, and standalone legacy databases.
async function firstWalletFileUnder(root: string, dir: string) {
  // Rsync copies directory symlinks without traversing them.
  if (!(await hasPhysicalDirectory(root, dir))) return
  for await (const path of filesBelow(root, dir)) {
    if (basename(path) === walletDbFile || (await dbKind(join(root, path))))
      return path
  }
}

/** Refuses to omit wallet data, including standalone legacy databases. */
export async function assertWalletsOutside(
  root: string,
  excludedDirs: readonly string[],
) {
  for (const dir of excludedDirs) {
    const path = await firstWalletFileUnder(root, dir)
    if (path)
      throw new Error(
        `Cannot back up: ${path} under excluded ${dir}/ may be a wallet. Move it out of ${dir}/ before backing up Bitcoin.`,
      )
  }
}

/** Cleans retired chainstate only under Core's base and network data directories. */
export async function cleanOldChainstates(root: string) {
  for (const networkDir of ['.', ...otherNetworkDirs]) {
    if (!(await statIfPresent(join(root, networkDir)))?.isDirectory()) continue
    const dir = join(networkDir, oldChainstateDir)
    const path = join(root, dir)
    if (
      (await statIfPresent(path))?.isDirectory() &&
      (await statIfPresent(join(path, 'CURRENT')))?.isFile() &&
      !(await firstWalletFileUnder(root, dir))
    )
      await fs.rm(path, { recursive: true, force: true })
  }
}

async function recoveryFiles(root: string, databases: Map<string, DbKind>) {
  const files = new Set<string>()
  const environments = new Set<string>()
  for (const [db, kind] of databases) {
    if (kind === 'bdb') environments.add(dirname(db))
    else files.add(`${db}-journal`)
  }
  for (const env of environments) {
    files.add(join(env, 'db.log'))
    files.add(join(env, '.walletlock'))
    const logs = join(env, 'database')
    if ((await statIfPresent(join(root, logs)))?.isDirectory()) {
      const entries = await fs.readdir(join(root, logs), {
        withFileTypes: true,
      })
      for (const entry of entries) {
        if (entry.isFile() && /^log\.\d{10}$/.test(entry.name))
          files.add(join(logs, entry.name))
      }
    }
  }
  const present: string[] = []
  for (const file of files) {
    if (
      !databases.has(file) &&
      (await statIfPresent(join(root, file)))?.isFile()
    )
      present.push(file)
  }
  return present
}

type ConfigSection = Map<string, CoreConfigValue[]>

function appendMainnetConfig(
  text: string,
  sections: Map<string, ConfigSection>,
) {
  for (const line of readVerbatimIni(text, coreConfigTrim)) {
    const key = line.section === null ? line.key : `${line.section}.${line.key}`
    const value = line.value
    const dot = key.indexOf('.')
    const section = sections.get(dot < 0 ? '' : key.slice(0, dot))
    if (!section) continue
    const { name, negated } = coreConfigOption(key.slice(dot + 1))
    const values = section.get(name) ?? []
    appendCoreConfigValue(values, value, negated)
    section.set(name, values)
  }
}

function volumeRelative(base: string, path: string) {
  const rel = relative(base, path)
  return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
    ? undefined
    : rel
}

async function volumeTarget(volume: string, rel: string) {
  const path = join(volume, rel)
  const target = await fs.realpath(path).catch(ignoreMissing)
  if (target === undefined)
    return (await statIfPresent(path))?.isSymbolicLink() ? null : undefined
  return volumeRelative(volume, target) === undefined ? null : target
}

function usesOtherLayout(section: ConfigSection) {
  return (
    section.has('walletdir') ||
    section.has('datadir') ||
    section.get('chain')?.some((chain) => chain !== 'main') ||
    ['testnet', 'testnet4', 'signet', 'regtest'].some((key) =>
      section
        .get(key)
        ?.some((value) => value === true || coreConfigBoolean(value)),
    )
  )
}

/** Autoload names. Undefined leaves an unmanaged or uncertain layout untouched. */
async function defaultLayoutWalletPaths(
  root: string,
  containerDataDir: string,
) {
  const read = async (name: string) => {
    const rel = volumeRelative(
      containerDataDir,
      resolve(containerDataDir, name),
    )
    if (!rel) return null
    const target = await volumeTarget(root, rel)
    return target == null ? target : fs.readFile(target, 'utf8')
  }

  const mainnet: ConfigSection = new Map()
  const defaults: ConfigSection = new Map()
  const sections = new Map([
    ['main', mainnet],
    ['', defaults],
  ])
  const addConfig = (text: string) => {
    appendMainnetConfig(text, sections)
    return [mainnet, defaults].some(usesOtherLayout)
  }
  const main = await read('bitcoin.conf')
  if (main === null || addConfig(main ?? '')) return undefined

  // Core reads includes from the primary configuration only.
  const includes = [
    ...(mainnet.get('includeconf') ?? []),
    ...(defaults.get('includeconf') ?? []),
  ]
  for (const include of includes) {
    if (typeof include !== 'string') return undefined
    const text = await read(include)
    if (text == null || addConfig(text)) return undefined
  }

  const names: unknown[] = [
    ...(mainnet.get('wallet') ?? []),
    ...(defaults.get('wallet') ?? []),
  ]
  const settings = mainnet.get('settings') ?? defaults.get('settings')
  if (settings?.length !== 0) {
    const settingsFile = settings?.[0] || 'settings.json'
    if (typeof settingsFile !== 'string') return undefined
    const text = await read(settingsFile)
    if (
      text === null ||
      (text === undefined && settingsFile !== 'settings.json')
    )
      return undefined
    if (text !== undefined) {
      const rw: { wallet?: unknown; walletdir?: unknown } = JSON.parse(text)
      if (rw.walletdir !== undefined) return undefined
      names.push(...[rw.wallet].flat())
    }
  }
  return names.filter((name): name is string => typeof name === 'string')
}

async function checkAutoloadPaths(
  root: string,
  names: string[],
  containerDataDir: string,
  oldBase: string,
  databases: Map<string, DbKind>,
) {
  const nextBase = join(containerDataDir, walletDir)
  for (const name of names) {
    const before = volumeRelative(containerDataDir, resolve(oldBase, name))
    const after = volumeRelative(containerDataDir, resolve(nextBase, name))
    if (before === undefined && isAbsolute(name)) continue
    const target =
      before === undefined || name.split(sep).includes('..')
        ? null
        : await volumeTarget(root, before)
    if (target === undefined) continue
    if (target !== null) {
      const path = relative(root, target)
      const database = (await statIfPresent(target))?.isDirectory()
        ? join(path, walletDbFile)
        : path
      const moving = databases.has(database)
      if (!moving && !(await statIfPresent(join(root, database)))) continue
      if (after === (moving ? join(walletDir, path) : before)) continue
    }
    const pathType = isAbsolute(name) ? 'absolute path' : 'relative path'
    throw new Error(
      `Cannot move wallet ${name}: its ${pathType} cannot be preserved. Load it by a direct relative name before updating.`,
    )
  }
}

/** Moves default-layout mainnet wallets. An existing wallets/ is final unless the move is pending. */
export async function moveLegacyWallets(
  root: string,
  containerDataDir: string,
) {
  const volume = await fs.realpath(root)
  const dest = join(volume, walletDir)
  const marker = join(volume, walletMoveMarker)
  const pending = await statIfPresent(marker)
  if (pending && (!pending.isFile() || pending.size !== 0))
    throw new Error(
      `Cannot move wallets: ${marker} is not a wallet move marker`,
    )
  const alreadyInWallets = (await statIfPresent(dest))?.isDirectory()
  if (alreadyInWallets && !pending) return

  const autoload = await defaultLayoutWalletPaths(volume, containerDataDir)
  if (autoload === undefined) {
    if (pending)
      throw new Error(
        'Cannot resume the wallet move without a confirmed default wallet layout',
      )
    console.info(
      'Cannot establish the default Bitcoin wallet layout; leaving wallets where they are',
    )
    return
  }
  const databases = await legacyWalletDatabases(volume)
  const oldBase = alreadyInWallets
    ? join(containerDataDir, walletDir)
    : containerDataDir
  await checkAutoloadPaths(
    volume,
    autoload,
    containerDataDir,
    oldBase,
    databases,
  )

  // An interrupted move must leave each unfinished wallet discoverable at its source.
  const files = [
    ...(await recoveryFiles(volume, databases)),
    ...databases.keys(),
  ]
  const directories = new Set(['.'])
  for (const file of files) {
    for (let dir = dirname(file); !directories.has(dir); dir = dirname(dir))
      directories.add(dir)
  }
  const shallowFirst = [...directories].sort((a, b) => a.length - b.length)
  for (const dir of shallowFirst) {
    const path = join(dest, dir)
    const stat = await statIfPresent(path)
    if (stat && !stat.isDirectory())
      throw new Error(`Cannot move wallets: ${path} is not a directory`)
  }
  for (const file of files) {
    const path = join(dest, file)
    if (await statIfPresent(path))
      throw new Error(`Cannot move wallets: ${path} already exists`)
  }

  if (!pending) await fs.writeFile(marker, '', { flag: 'wx' })
  for (const dir of shallowFirst)
    await fs.mkdir(join(dest, dir), { recursive: true })
  for (const file of files)
    await fs.rename(join(volume, file), join(dest, file))
  for (const dir of shallowFirst.reverse()) {
    if (dir === '.') continue
    await fs.rmdir(join(volume, dir)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOTEMPTY') ignoreMissing(error)
    })
  }
  await fs.unlink(marker)
}
