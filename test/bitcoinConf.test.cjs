const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

require.extensions['.ts'] = (module, filename) => {
  module._compile(
    ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
      fileName: filename,
    }).outputText,
    filename,
  )
}

const { bitcoinConfFile } = require('../startos/fileModels/bitcoin.conf.ts')
const { i2pdConfFile } = require('../startos/fileModels/i2pd.conf.ts')

for (const setting of ['connect=', 'connect=0']) {
  test(`${setting} disables automatic peers across unrelated writes`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    await writeFile(path, `${setting}\n`)

    const { connectpeer } = await conf.read().once()
    assert.equal(connectpeer.selection, 'connect')
    assert.deepEqual(connectpeer.value.peers, [])

    await conf.merge({}, { dbcache: 512 })
    assert.match(await readFile(path, 'utf8'), /^connect=0$/m)

    await conf.merge(
      {},
      {
        connectpeer: { selection: 'addnode', value: { peers: [] } },
      },
    )
    assert.doesNotMatch(await readFile(path, 'utf8'), /^connect=/m)
  })
}

test('blank text entries do not invalidate nonempty peer entries', () => {
  for (const key of ['addnode', 'connect']) {
    const input = `blocknotify=\n${key}=\n${key}=192.0.2.1:8333\n`
    const parsed = bitcoinConfFile.validate(bitcoinConfFile.readData(input))
    assert.deepEqual(parsed.connectpeer.value.peers, ['192.0.2.1:8333'])
    const output = bitcoinConfFile.writeData(parsed)
    assert.ok(output.includes(`${key}=192.0.2.1:8333\n`))
    assert.doesNotMatch(output, /^(?:blocknotify|addnode|connect)=$/m)
  }
})

for (const [before, peerLines, selection] of [
  [
    'connect=0\naddnode=192.0.2.1:8333\n',
    ['connect=0', 'addnode=192.0.2.1:8333'],
    'connect',
  ],
  [
    'connect=192.0.2.2:8333\naddnode=192.0.2.1:8333\n',
    ['connect=192.0.2.2:8333', 'addnode=192.0.2.1:8333'],
    'connect',
  ],
  ['connect=\nconnect=192.0.2.1:8333\n', ['connect=192.0.2.1:8333'], 'connect'],
  ['addnode=\naddnode=192.0.2.1:8333\n', ['addnode=192.0.2.1:8333'], 'addnode'],
  ['addnode=\n', [], 'addnode'],
]) {
  test(`merges peer config ${JSON.stringify(before)}`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    await writeFile(path, `${before}blocknotify=\n`)

    assert.equal((await conf.read().once()).connectpeer.selection, selection)
    await conf.merge({}, { maxmempool: 256 })

    const text = await readFile(path, 'utf8')
    assert.deepEqual(text.match(/^(?:connect|addnode)=.*$/gm) ?? [], peerLines)
    assert.doesNotMatch(text, /^blocknotify=/m)
    const merged = await conf.read().once()
    assert.equal(merged.connectpeer.selection, selection)
    assert.equal(merged.maxmempool, 256)
  })
}

test('switching from Add Node to Connect drops the old Add Node list', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'addnode=192.0.2.1:8333\n')

  await conf.merge(
    {},
    {
      connectpeer: {
        selection: 'connect',
        value: { peers: ['192.0.2.2:8333'] },
      },
    },
  )
  const text = await readFile(path, 'utf8')
  assert.deepEqual(text.match(/^(?:connect|addnode)=.*$/gm) ?? [], [
    'connect=192.0.2.2:8333',
  ])
})

for (const password of [
  'one=two;three',
  '"one=two"',
  'one\\;two',
  'true',
  '',
]) {
  test(`I2PControl reads and preserves the literal password ${JSON.stringify(password)}`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'i2pd-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'i2pd.conf')
    const conf = i2pdConfFile.withPath(path)
    await writeFile(
      path,
      `i2pcontrol.port=17650\n[i2pcontrol]\nenabled=yes\npassword=${password} # comment\n`,
    )

    assert.deepEqual((await conf.read().once()).i2pcontrol, {
      address: '127.0.0.1',
      enabled: true,
      port: 17650,
      password,
    })
    await conf.merge({}, { bandwidth: 'L' })
    const written = await readFile(path, 'utf8')
    assert.ok(written.split('\n').includes(`password=${password}`))
    const saved = (await conf.read().once()).i2pcontrol
    assert.equal(saved.password, password)
    assert.equal(saved.port, 17650)
    assert.equal(saved.enabled, true)
  })
}
