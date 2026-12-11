import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import {
  assertWalletsOutside,
  cleanOldChainstates,
  moveLegacyWallets,
} from '../startos/walletLayout.ts'

const containerDataDir = '/root/.bitcoin'
const sqliteWallet = Buffer.alloc(512)
sqliteWallet.write('SQLite format 3\0')
Buffer.from('f9beb4d9', 'hex').copy(sqliteWallet, 68)
const bdbWallet = Buffer.alloc(4096)
Buffer.from('62310500', 'hex').copy(bdbWallet, 12)

async function fixture(t: TestContext, files: Record<string, string | Buffer>) {
  const root = await fs.mkdtemp(join(tmpdir(), 'wallet-layout-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  for (const [file, value] of Object.entries(files)) {
    const path = join(root, file)
    await fs.mkdir(dirname(path), { recursive: true })
    await fs.writeFile(path, value)
  }
  return root
}

test('moves a default wallet, nested wallets and the shared BDB environment without moving other data', async (t) => {
  const unrelatedDb = Buffer.from(sqliteWallet)
  unrelatedDb.fill(0, 68, 72)
  const wallets = {
    'wallet.dat': sqliteWallet,
    'blocks/wallet.dat': sqliteWallet,
    'blocks/database/wallet.dat': sqliteWallet,
    legacy: bdbWallet,
    'database/log.0000000001': 'log',
    'db.log': 'diagnostics',
  }
  const unrelated = {
    'blocks/blk00000.dat': 'blocks',
    'blocks/database/local.bak': 'kept with original data',
    'settings.json': '{"wallet":["blocks","blocks/database","legacy","tmp"]}',
    'tmp/snap/snapshot': 'derived data, not a wallet',
    'other/wallet.dat': unrelatedDb,
    'legacy.bak': bdbWallet,
    'database/unrelated': 'not a log',
  }
  const root = await fixture(t, { ...wallets, ...unrelated })

  await moveLegacyWallets(root, containerDataDir)
  await moveLegacyWallets(root, containerDataDir)

  for (const [file, value] of Object.entries(wallets)) {
    assert.deepEqual(
      await fs.readFile(join(root, 'wallets', file)),
      typeof value === 'string' ? Buffer.from(value) : value,
    )
    await assert.rejects(fs.lstat(join(root, file)), { code: 'ENOENT' })
  }
  for (const [file, value] of Object.entries(unrelated))
    assert.deepEqual(
      await fs.readFile(join(root, file)),
      typeof value === 'string' ? Buffer.from(value) : value,
    )
})

test('moves mainnet SQLite but leaves legacy wallets in other network directories', async (t) => {
  const untouched = {
    'testnet3/wallets/t/wallet.dat': bdbWallet,
    'testnet3/wallets/t/database/log.0000000001': Buffer.from('recovery log'),
    'testnet4/wallets/t/wallet.dat': bdbWallet,
    'signet/wallets/t/wallet.dat': bdbWallet,
    'regtest/wallets/t/wallet.dat': bdbWallet,
  }
  const mainnetWallet = 'testnet4/wallet.dat'
  const root = await fixture(t, { ...untouched, [mainnetWallet]: sqliteWallet })

  await moveLegacyWallets(root, containerDataDir)

  for (const [file, contents] of Object.entries(untouched)) {
    assert.deepEqual(await fs.readFile(join(root, file)), contents)
    await assert.rejects(fs.lstat(join(root, 'wallets', file)), {
      code: 'ENOENT',
    })
  }
  assert.deepEqual(
    await fs.readFile(join(root, 'wallets', mainnetWallet)),
    sqliteWallet,
  )
  await assert.rejects(fs.lstat(join(root, mainnetWallet)), { code: 'ENOENT' })
})

test('startup cleanup leaves a migrated chainstate.old wallet in place', async (t) => {
  const root = await fixture(t, {
    'chainstate.old/wallet.dat': sqliteWallet,
    'chainstate.old/CURRENT': 'MANIFEST-000001\n',
    'testnet4/chainstate.old/CURRENT': 'MANIFEST-000001\n',
    'other/chainstate.old/CURRENT': 'unrelated data',
  })

  await moveLegacyWallets(root, containerDataDir)
  await cleanOldChainstates(root)

  assert.deepEqual(
    await fs.readFile(join(root, 'wallets/chainstate.old/wallet.dat')),
    sqliteWallet,
  )
  await fs.access(join(root, 'other/chainstate.old/CURRENT'))
  for (const dir of ['chainstate.old', 'testnet4/chainstate.old'])
    await assert.rejects(fs.access(join(root, dir)), { code: 'ENOENT' })
})

test('startup cleanup leaves a wallet in an explicitly configured old chainstate directory', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf': 'walletdir=/root/.bitcoin/chainstate.old\n',
    'chainstate.old/CURRENT': 'MANIFEST-000001\n',
    'chainstate.old/example/wallet.dat': sqliteWallet,
  })

  await moveLegacyWallets(root, containerDataDir)
  await cleanOldChainstates(root)

  assert.deepEqual(
    await fs.readFile(join(root, 'chainstate.old/example/wallet.dat')),
    sqliteWallet,
  )
})

test('an existing wallets directory leaves off-layout databases in place', async (t) => {
  const root = await fixture(t, {
    'wallets/coin/wallet.dat': sqliteWallet,
    'wallet.dat': sqliteWallet,
    'external-wallet/wallet.dat': sqliteWallet,
    'settings.json': '{"wallet":["coin","/root/.bitcoin/external-wallet"]}',
  })

  await moveLegacyWallets(root, containerDataDir)

  await fs.access(join(root, 'wallets/coin/wallet.dat'))
  await fs.access(join(root, 'wallet.dat'))
  await fs.access(join(root, 'external-wallet/wallet.dat'))
  await assert.rejects(fs.lstat(join(root, 'wallets/wallet.dat')), {
    code: 'ENOENT',
  })
})

test('a destination conflict on retry leaves every legacy wallet in place', async (t) => {
  const root = await fixture(t, {
    'a/wallet.dat': sqliteWallet,
    'tmp/wallet.dat': sqliteWallet,
  })
  const interruption = t.mock.method(fs, 'rename', async () => {
    throw new Error('interrupted')
  })
  await assert.rejects(moveLegacyWallets(root, containerDataDir), /interrupted/)
  interruption.mock.restore()
  await fs.writeFile(join(root, 'wallets/tmp/wallet.dat'), 'existing database')

  await assert.rejects(
    moveLegacyWallets(root, containerDataDir),
    /wallets\/tmp\/wallet\.dat already exists/,
  )
  assert.deepEqual(await fs.readFile(join(root, 'a/wallet.dat')), sqliteWallet)
  assert.deepEqual(
    await fs.readFile(join(root, 'tmp/wallet.dat')),
    sqliteWallet,
  )
  assert.equal(
    await fs.readFile(join(root, 'wallets/tmp/wallet.dat'), 'utf8'),
    'existing database',
  )
})

test('retry after an interruption finds the wallet and retains its recovery journal', async (t) => {
  const root = await fixture(t, {
    'blocks/wallet.dat': sqliteWallet,
    'blocks/wallet.dat-journal': 'recovery journal',
  })
  const rename = fs.rename
  const interruption = t.mock.method(
    fs,
    'rename',
    async (source: string, dest: string) => {
      if (source === join(root, 'blocks/wallet.dat'))
        throw new Error('interrupted')
      await rename(source, dest)
    },
  )

  await assert.rejects(moveLegacyWallets(root, containerDataDir), /interrupted/)
  interruption.mock.restore()
  assert.deepEqual(
    await fs.readFile(join(root, 'blocks/wallet.dat')),
    sqliteWallet,
  )
  assert.equal(
    await fs.readFile(join(root, 'wallets/blocks/wallet.dat-journal'), 'utf8'),
    'recovery journal',
  )

  await moveLegacyWallets(root, containerDataDir)
  assert.deepEqual(
    await fs.readFile(join(root, 'wallets/blocks/wallet.dat')),
    sqliteWallet,
  )

  await fs.writeFile(join(root, 'wallet.dat'), sqliteWallet)
  await moveLegacyWallets(root, containerDataDir)
  await fs.access(join(root, 'wallet.dat'))
})

test('a saved absolute wallet path does not become an autoload entry for a missing file', async (t) => {
  const root = await fixture(t, {
    'tmp/wallet.dat': sqliteWallet,
    'settings.json': '{"wallet":["/root/.bitcoin/tmp"]}',
  })

  await assert.rejects(
    moveLegacyWallets(root, containerDataDir),
    /absolute path cannot be preserved/,
  )
  assert.deepEqual(
    await fs.readFile(join(root, 'tmp/wallet.dat')),
    sqliteWallet,
  )
  await assert.rejects(fs.lstat(join(root, 'wallets')), { code: 'ENOENT' })
})

for (const name of ['/root/.bitcoin/wallet-link', 'wallet-link']) {
  test(`an autoload path through ${name} prevents moving its target`, async (t) => {
    const root = await fixture(t, {
      'tmp/wallet.dat': sqliteWallet,
      'settings.json': JSON.stringify({ wallet: [name] }),
    })
    await fs.symlink('tmp', join(root, 'wallet-link'), 'dir')

    await assert.rejects(
      moveLegacyWallets(root, containerDataDir),
      /wallet-link: its (absolute|relative) path cannot be preserved/,
    )
    await fs.access(join(root, 'tmp/wallet.dat'))
    await assert.rejects(fs.lstat(join(root, 'wallets')), { code: 'ENOENT' })
  })
}

test('backup preflight guards the excluded subtree, not its siblings or matching wallet names', async (t) => {
  const root = await fixture(t, {
    'tmp/snap/snapshot': 'derived data',
    'tmp/explicit/wallet.dat': sqliteWallet,
    'wallets/tmp/snap/wallet.dat': sqliteWallet,
  })
  await assertWalletsOutside(root, ['tmp/snap'])

  // A wallet.dat of any network stops the backup.
  const testnet4Wallet = Buffer.from(sqliteWallet)
  testnet4Wallet.writeUInt32BE(0x1c163f28, 68)
  await fs.writeFile(join(root, 'tmp/snap/wallet.dat'), testnet4Wallet)

  await assert.rejects(
    assertWalletsOutside(root, ['tmp/snap']),
    /tmp\/snap\/wallet\.dat under excluded tmp\/snap\//,
  )
})

test('a nested backup exclusion does not follow a directory symlink', async (t) => {
  const root = await fixture(t, {
    'persistent/snap/wallet.dat': sqliteWallet,
  })
  await fs.symlink('persistent', join(root, 'tmp'), 'dir')

  await assertWalletsOutside(root, ['tmp/snap'])
})

test('backup preflight protects standalone legacy wallets in an excluded wallet directory', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf': 'walletdir=/root/.bitcoin/chainstate_snapshot/legacy\n',
    'chainstate_snapshot/000003.ldb': Buffer.alloc(4096),
    'chainstate_snapshot/legacy/savings': bdbWallet,
  })

  await moveLegacyWallets(root, containerDataDir)

  await assert.rejects(
    assertWalletsOutside(root, ['chainstate_snapshot']),
    /chainstate_snapshot\/legacy\/savings under excluded chainstate_snapshot\//,
  )
})

test('an included walletdir leaves every wallet in place', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf':
      'server=1\nmain.includeconf=/root/.bitcoin/extra.conf # wallet settings\n',
    'extra.conf': 'walletdir=/root/.bitcoin/custom\n',
    'custom/foo/wallet.dat': sqliteWallet,
    'blocks/wallet.dat': sqliteWallet,
  })

  await moveLegacyWallets(root, containerDataDir)

  for (const file of ['custom/foo/wallet.dat', 'blocks/wallet.dat'])
    await fs.access(join(root, file))
  await assert.rejects(fs.access(join(root, 'wallets')), { code: 'ENOENT' })
})

test('an absolute wallet setting in an included mainnet section prevents a move', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf': 'includeconf=extra.conf\n',
    'extra.conf': '[main]\nwallet=/root/.bitcoin/tmp # existing wallet\n',
    'tmp/wallet.dat': sqliteWallet,
  })

  await assert.rejects(
    moveLegacyWallets(root, containerDataDir),
    /absolute path/,
  )
  await fs.access(join(root, 'tmp/wallet.dat'))
  await assert.rejects(fs.access(join(root, 'wallets')), { code: 'ENOENT' })
})

test('a custom settings file protects the wallets it autoloads by absolute path', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf': 'settings=wallet-settings.json\n',
    'wallet-settings.json': '{"wallet":["/root/.bitcoin/tmp"]}',
    'tmp/wallet.dat': sqliteWallet,
  })

  await assert.rejects(
    moveLegacyWallets(root, containerDataDir),
    /absolute path/,
  )
  await fs.access(join(root, 'tmp/wallet.dat'))
})

test('negated and non-mainnet includes do not opt a default mainnet wallet out of migration', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf':
      'includeconf=unused.conf\nnoincludeconf=1\n[test]\nincludeconf=test.conf\n',
    'tmp/wallet.dat': sqliteWallet,
  })

  await moveLegacyWallets(root, containerDataDir)

  await fs.access(join(root, 'wallets/tmp/wallet.dat'))
  await assert.rejects(fs.access(join(root, 'tmp/wallet.dat')), {
    code: 'ENOENT',
  })
})

test('an external include prevents moving wallets from an unconfirmed layout', async (t) => {
  const tree = await fixture(t, {
    'main/bitcoin.conf': 'includeconf=../external.conf\n',
    'main/tmp/wallet.dat': sqliteWallet,
    'external.conf': '# not part of the package volume\n',
  })
  const root = join(tree, 'main')

  await moveLegacyWallets(root, containerDataDir)

  await fs.access(join(root, 'tmp/wallet.dat'))
  await assert.rejects(fs.access(join(root, 'wallets')), { code: 'ENOENT' })
})

test('a saved path through the parent directory prevents moving the wallet it loads', async (t) => {
  const root = await fixture(t, {
    'tmp/wallet.dat': sqliteWallet,
    'settings.json': '{"wallet":["../.bitcoin/tmp"]}',
  })

  await assert.rejects(moveLegacyWallets(root, containerDataDir))
  await fs.access(join(root, 'tmp/wallet.dat'))
  await assert.rejects(fs.lstat(join(root, 'wallets')), { code: 'ENOENT' })
})

test('backup preflight protects standalone BDB wallets in a custom wallet directory', async (t) => {
  const root = await fixture(t, {
    'bitcoin.conf':
      'walletdir=/root/.bitcoin/tmp/snap/custom\nwallet=legacy.dat\n',
    'tmp/snap/custom/legacy.dat': bdbWallet,
  })

  await moveLegacyWallets(root, containerDataDir)
  await assert.rejects(
    assertWalletsOutside(root, ['tmp/snap']),
    /tmp\/snap\/custom\/legacy\.dat under excluded tmp\/snap\//,
  )
})
