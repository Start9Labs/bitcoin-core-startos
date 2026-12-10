import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { generatedMainExcludes } from '../startos/backups/excludes.ts'

async function dataDir(t: TestContext, files: string[]) {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-backup-'))
  t.after(() => rm(dir, { force: true, recursive: true }))
  await Promise.all(
    files.map(async (file) => {
      const path = join(dir, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, 'fixture')
    }),
  )
  return dir
}

const download = 'tmp/snap/snapshot'

test('excludes generated Bitcoin data at the volume root', async (t) => {
  const root = await dataDir(t, [
    'chainstate_snapshot/base_blockhash',
    'chainstate_snapshot/CURRENT',
    'chainstate_snapshot/000001.ldb',
    'debug.log',
    'mempool.dat',
    'mempool.dat.new',
    download,
  ])
  assert.deepEqual((await generatedMainExcludes(root, download)).sort(), [
    '/chainstate_snapshot/',
    '/debug.log',
    '/mempool.dat',
    '/mempool.dat.new',
    '/tmp/snap/snapshot',
  ])
})

test('keeps wallet directories despite generated path names', async (t) => {
  const root = await dataDir(t, [
    'chainstate_snapshot/000001.ldb',
    'chainstate_snapshot/LOG/wallet.dat',
    'chainstate_snapshot/wallet.dat',
    'debug.log/wallet.dat',
    'mempool.dat/wallet.dat',
    'tmp/wallet.dat',
  ])
  assert.deepEqual((await generatedMainExcludes(root, download)).sort(), [
    '/chainstate_snapshot/000001.ldb',
    '/mempool.dat.new',
    '/tmp/snap/snapshot',
  ])
})
