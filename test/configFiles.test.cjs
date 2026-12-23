const assert = require('node:assert/strict')
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')

const { peerConfig } = require('../startos/actions/config/peers.ts')
const {
  bitcoinConfFile,
  fullConfigSpec,
  reliesOnI2p,
  usesI2p,
} = require('../startos/fileModels/bitcoin.conf.ts')
const { storeJson } = require('../startos/fileModels/store.json.ts')

for (const setting of ['connect=', 'connect=0', 'noconnect=1', 'noconnect=']) {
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
    const text = await readFile(path, 'utf8')
    assert.match(text, /^noconnect=1$/m)
    assert.doesNotMatch(text, /^connect=/m)
    assert.equal((await conf.read().once()).connectpeer.selection, 'connect')

    await conf.merge(
      {},
      {
        connectpeer: { selection: 'addnode', value: { peers: [] } },
      },
    )
    assert.doesNotMatch(await readFile(path, 'utf8'), /^(?:no)?connect=/m)
  })
}

test('the first boolean is used and a blank value enables it', () => {
  const parsed = bitcoinConfFile.validate(
    bitcoinConfFile.readData('persistmempool=\npersistmempool=0\n'),
  )
  assert.equal(parsed.persistmempool, true)
  assert.match(bitcoinConfFile.writeData(parsed), /^persistmempool=1$/m)
})

for (const settings of [
  'noblocksonly=0\nblocksonly=0\nblocksonly=1\n',
  'blocksonly=0\nnoblocksonly=1\nblocksonly=1\nblocksonly=0\n',
]) {
  test(`preserves Blocks Only on merge (${JSON.stringify(settings)})`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    await writeFile(path, settings)

    assert.equal((await conf.read().once()).blocksonly, true)
    await conf.merge({}, { dbcache: 512 })

    const text = await readFile(path, 'utf8')
    assert.deepEqual(text.match(/^(?:no)?blocksonly=.*$/gm), ['blocksonly=1'])
  })
}

test('a final scalar negation survives an unrelated merge but not an edit', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(
    path,
    'blocksonly=1\nnoblocksonly=1\nincludeconf=other.conf\n',
  )
  await writeFile(join(dir, 'other.conf'), 'blocksonly=1\n')

  assert.equal((await conf.read().once()).blocksonly, false)
  await conf.merge({}, { dbcache: 512 })
  let text = await readFile(path, 'utf8')
  assert.match(text, /^includeconf=other\.conf$/m)
  assert.deepEqual(text.match(/^(?:no)?blocksonly=.*$/gm), ['noblocksonly=1'])

  await conf.merge({}, { blocksonly: true })
  text = await readFile(path, 'utf8')
  assert.deepEqual(text.match(/^(?:no)?blocksonly=.*$/gm), ['blocksonly=1'])
})

for (const [settings, key, value, lines] of [
  [
    'datacarriersize=42\ndatacarriersize=83\n',
    'datacarriersize',
    42,
    ['datacarriersize=42'],
  ],
  [
    'datacarriersize=\ndatacarriersize=83\n',
    'datacarriersize',
    0,
    ['datacarriersize=0'],
  ],
  ['maxmempool=50\nmaxmempool=300\n', 'maxmempool', 50, ['maxmempool=50']],
  [
    'maxmempool=50\nnomaxmempool=1\nmaxmempool=300\nmaxmempool=200\n',
    'maxmempool',
    300,
    ['maxmempool=300'],
  ],
  [
    'maxmempool=50\nnomaxmempool=1\n',
    'maxmempool',
    undefined,
    ['nomaxmempool=1'],
  ],
  ['prune=550\nnoprune=1\n', 'prune', 0, ['noprune=1']],
  ['nomaxmempool=0\nmaxmempool=300\n', 'maxmempool', 1, ['maxmempool=1']],
  ['norpcthreads=0\nrpcthreads=16\n', 'rpcthreads', 1, ['rpcthreads=1']],
  ['rpcthreads=2\nrpcthreads=16\n', 'rpcthreads', 2, ['rpcthreads=2']],
  ['rpcthreads=8.5\nrpcthreads=16\n', 'rpcthreads', 8, ['rpcthreads=8']],
  [
    'minrelaytxfee=0.00000001\nminrelaytxfee=0.00001\n',
    'minrelaytxfee',
    0.00000001,
    ['minrelaytxfee=0.00000001'],
  ],
  [
    'maxuploadtarget=25m\nmaxuploadtarget=100\n',
    'maxuploadtarget',
    undefined,
    ['maxuploadtarget=25m'],
  ],
  ['prune=0\nprune=1000\n', 'prune', 0, ['prune=0']],
  ['noprune=0\nprune=550\n', 'prune', 1, ['prune=1']],
  ['prune=1e3\nprune=0\n', 'prune', 1, ['prune=1']],
  ['prune=2\n', 'prune', 550, ['prune=550']],
]) {
  test(`round-trips numeric settings (${JSON.stringify(settings)})`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    await writeFile(path, settings)

    assert.equal((await conf.read().once())[key], value)
    await conf.merge({}, { dbcache: 512 })

    const text = await readFile(path, 'utf8')
    const pattern = new RegExp(`^(?:no)?${key}=.*$`, 'gm')
    assert.deepEqual(text.match(pattern) ?? [], lines)
    assert.equal((await conf.read().once())[key], value)
  })
}

test('RPC thread bounds apply to submitted settings', async () => {
  const { validator } = await fullConfigSpec
    .filter({ rpcthreads: true })
    .build({ effects: {}, prefill: null })
  assert.equal(validator.safeParse({ rpcthreads: 1 }).success, false)
  assert.equal(validator.safeParse({ rpcthreads: 4 }).success, true)
})

test('editing a negated number replaces the negation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'maxmempool=50\nnomaxmempool=1\n')

  await conf.merge({}, { maxmempool: 300 })

  const text = await readFile(path, 'utf8')
  assert.deepEqual(text.match(/^(?:no)?maxmempool=.*$/gm), ['maxmempool=300'])
})

test('a number in MiB replaces a suffixed upload target', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'maxuploadtarget=25m\nmaxuploadtarget=100\n')

  await conf.merge({}, { maxuploadtarget: 200 })

  const text = await readFile(path, 'utf8')
  assert.deepEqual(text.match(/^maxuploadtarget=.*$/gm), [
    'maxuploadtarget=200',
  ])
})

test('saving an archival prefill preserves the included pruning target', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'noprune=1\nincludeconf=other.conf\n')
  await writeFile(join(dir, 'other.conf'), 'prune=550\n')

  const { prune } = await conf.read().once()
  await conf.merge({}, { prune, dbcache: 512 })

  const text = await readFile(path, 'utf8')
  assert.match(text, /^includeconf=other\.conf$/m)
  assert.deepEqual(text.match(/^(?:no)?prune=.*$/gm), ['noprune=1'])

  await conf.merge({}, { prune: 1000 })
  assert.deepEqual(
    (await readFile(path, 'utf8')).match(/^(?:no)?prune=.*$/gm),
    ['prune=1000'],
  )
})

test('the package RPC limit does not override an included limit after negation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(
    path,
    'rpcmaxconnections=64\nnorpcmaxconnections=1\nincludeconf=other.conf\n',
  )
  await writeFile(join(dir, 'other.conf'), 'rpcmaxconnections=48\n')

  await conf.merge({}, { dbcache: 512 })
  const text = await readFile(path, 'utf8')
  const pattern = /^(?:no)?rpcmaxconnections=.*$/gm
  assert.match(text, /^includeconf=other\.conf$/m)
  assert.deepEqual(text.match(pattern), ['norpcmaxconnections=1'])

  await conf.merge({}, { rpcmaxconnections: 32 })
  assert.deepEqual((await readFile(path, 'utf8')).match(pattern), [
    'rpcmaxconnections=32',
  ])
})

test('an absent RPC connection limit receives the package default', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, '')

  await conf.merge({}, { dbcache: 512 })
  assert.match(await readFile(path, 'utf8'), /^rpcmaxconnections=64$/m)
})

test('enabling pruning writes an explicit transaction index override', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'notxindex=1\nincludeconf=other.conf\n')
  await writeFile(join(dir, 'other.conf'), 'txindex=1\n')

  await conf.merge({}, { prune: 550 })

  const text = await readFile(path, 'utf8')
  assert.match(text, /^prune=550$/m)
  assert.match(text, /^includeconf=other\.conf$/m)
  assert.deepEqual(text.match(/^(?:no)?txindex=.*$/gm), ['txindex=0'])
})

test('Core’s enabled block filter modes survive a save', () => {
  for (const [text, setting] of [
    ['blockfilterindex=\n', '1'],
    ['blockfilterindex=1\n', '1'],
    ['blockfilterindex=1\nblockfilterindex=basic\n', '1'],
    [
      'blockfilterindex=0\nnoblockfilterindex=1\nblockfilterindex=basic\n',
      'basic',
    ],
  ]) {
    const parsed = bitcoinConfFile.validate(bitcoinConfFile.readData(text))
    assert.equal(parsed.blockfilters.blockfilterindex, true)
    const output = bitcoinConfFile.writeData(parsed)
    assert.deepEqual(output.match(/^(?:no)?blockfilterindex=.*$/gm), [
      `blockfilterindex=${setting}`,
    ])
  }
})

test('an unrelated merge keeps all-types block filtering with an include', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'blockfilterindex=1\nincludeconf=filters.conf\n')
  await writeFile(join(dir, 'filters.conf'), 'blockfilterindex=1\n')

  await conf.merge({}, { dbcache: 512 })

  const text = await readFile(path, 'utf8')
  assert.match(text, /^includeconf=filters\.conf$/m)
  assert.match(text, /^blockfilterindex=1$/m)
})

test('saving the Other Settings prefill preserves included settings', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'bitcoin.conf')
  const conf = bitcoinConfFile.withPath(path)
  await writeFile(path, 'includeconf=other.conf\n')
  await writeFile(
    join(dir, 'other.conf'),
    'blockfilterindex=1\npeerblockfilters=1\ndisablewallet=1\n',
  )

  const prefill = await conf.read().once()
  assert.equal(prefill.blockfilters.blockfilterindex, null)
  assert.equal(prefill.wallet.enable, null)
  await conf.merge(
    {},
    {
      blockfilters: prefill.blockfilters,
      wallet: prefill.wallet,
      dbcache: 512,
    },
  )

  const text = await readFile(path, 'utf8')
  assert.match(text, /^includeconf=other\.conf$/m)
  assert.doesNotMatch(text, /^(?:disablewallet|blockfilterindex)=/m)
})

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
    ['addnode=192.0.2.1:8333', 'noconnect=1'],
    'connect',
  ],
  [
    'noconnect=1\naddnode=192.0.2.1:8333\n',
    ['addnode=192.0.2.1:8333', 'noconnect=1'],
    'connect',
  ],
  [
    'connect=192.0.2.2:8333\nnoconnect=1\naddnode=192.0.2.1:8333\n',
    ['addnode=192.0.2.1:8333', 'noconnect=1'],
    'connect',
  ],
  [
    'connect=192.0.2.2:8333\nnoconnect=1\nconnect=192.0.2.3:8333\n',
    ['connect=192.0.2.3:8333'],
    'connect',
  ],
  [
    'noconnect=1\nconnect=192.0.2.3:8333\n',
    ['connect=192.0.2.3:8333'],
    'connect',
  ],
  [
    'connect=192.0.2.2:8333\nnoconnect=0\n',
    ['connect=192.0.2.2:8333', 'noconnect=0'],
    'connect',
  ],
  ['noconnect=0\n', ['noconnect=0'], 'connect'],
  ...['\u00a01', '\v', '\f'].map((value) => [
    `connect=192.0.2.2:8333\nnoconnect=${value}\n`,
    ['connect=192.0.2.2:8333', 'noconnect=0'],
    'connect',
  ]),
  [
    'connect=192.0.2.2:8333\naddnode=192.0.2.1:8333\n',
    ['addnode=192.0.2.1:8333', 'connect=192.0.2.2:8333'],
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
    assert.deepEqual(
      (text.match(/^(?:connect|noconnect|addnode)=.*$/gm) ?? []).sort(),
      peerLines,
    )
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
  assert.deepEqual(text.match(/^(?:connect|noconnect|addnode)=.*$/gm) ?? [], [
    'connect=192.0.2.2:8333',
  ])
})

for (const suffix of ['', 'noconnect=0\n']) {
  test(`clearing Connect peers writes the rollback-safe flag (${JSON.stringify(suffix)})`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    await writeFile(path, `connect=192.0.2.1:8333\n${suffix}`)

    await conf.merge(
      {},
      {
        connectpeer: { selection: 'connect', value: { peers: [] } },
      },
    )
    const text = await readFile(path, 'utf8')
    assert.deepEqual(text.match(/^(?:no)?connect=.*$/gm), ['noconnect=1'])
  })
}

test('writes the I2P setting that bundled-router releases can read', () => {
  const conf = bitcoinConfFile.validate(
    bitcoinConfFile.readData(
      'i2psam=127.0.0.1:7656\nonlynet=onion\nonlynet=I2P\n',
    ),
  )
  const text = bitcoinConfFile.writeData(conf)
  assert.match(text, /^i2psam=127\.0\.0\.1:7656$/m)
  assert.match(text, /^onlynet=onion$/m)
  assert.match(text, /^onlynet=i2p$/m)
})

test('an I2P-only node gets I2P back rather than clearnet', () => {
  const conf = bitcoinConfFile.validate(
    bitcoinConfFile.readData('onlynet=i2p\n'),
  )
  const text = bitcoinConfFile.writeData(conf)
  assert.match(text, /^onlynet=i2p$/m)
  assert.match(text, /^i2psam=127\.0\.0\.1:7656$/m)
})

for (const selection of ['enabled', 'disabled']) {
  test(`the I2P task saves ${selection} without submitting other peer settings`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'bitcoin-conf-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const path = join(dir, 'bitcoin.conf')
    const conf = bitcoinConfFile.withPath(path)
    const store = storeJson.withPath(join(dir, 'store.json'))
    await writeFile(path, 'maxconnections=80\nnoconnect=1\n')
    t.mock.method(bitcoinConfFile, 'read', conf.read.bind(conf))
    t.mock.method(bitcoinConfFile, 'merge', conf.merge.bind(conf))
    t.mock.method(storeJson, 'merge', store.merge.bind(store))

    const fullForm = await peerConfig.getInput({
      effects: { eventId: 'peer-settings' },
      prefill: null,
    })
    assert.ok(fullForm.spec.onlynet)

    const effects = { eventId: 'i2p-task' }
    const prefill = {
      i2psam: { selection: 'enabled', value: { i2pacceptincoming: false } },
    }
    const form = await peerConfig.getInput({ effects, prefill })
    assert.deepEqual(Object.keys(form.spec), ['i2psam'])
    assert.deepEqual(form.value, prefill)
    assert.equal(
      await peerConfig.run({
        effects,
        input:
          selection === 'enabled'
            ? form.value
            : { i2psam: { selection, value: {} } },
      }),
      null,
    )

    const { connectpeer, raw } = await conf.read().once()
    assert.equal(raw.maxconnections, 80)
    assert.deepEqual(connectpeer, {
      selection: 'connect',
      value: { peers: [] },
    })
    assert.equal(raw.onlynet, undefined)
    assert.equal(Boolean(raw.i2psam), selection === 'enabled')
    assert.equal(raw.i2pacceptincoming, false)
  })
}

test('Onlynet decides whether an enabled I2P is used', () => {
  const uses = (text) =>
    usesI2p(bitcoinConfFile.validate(bitcoinConfFile.readData(text)))
  const on = 'i2psam=127.0.0.1:7656\n'
  assert.equal(uses(''), false)
  assert.equal(uses(on), true)
  assert.equal(uses(`${on}onlynet=onion\n`), false)
  assert.equal(uses(`${on}onlynet=cjdns\n`), false)
  assert.equal(uses(`${on}onlynet=onion\nonlynet=i2p\n`), true)
})

for (const [settings, relies] of [
  ['', false],
  ['onlynet=onion\n', false],
  ['onlynet=I2P\n', true],
  ['privatebroadcast=0\n', false],
  ['privatebroadcast=1\n', true],
  ['noprivatebroadcast=0\n', true],
  ['addnode=1.2.3.4:8333\n', false],
  ['addnode=1.2.3.4:8333\naddnode=abc.b32.i2p:0\n', true],
  ['connect=abc.b32.i2p:0\n', true],
  ['seednode=abc.b32.i2p\n', true],
  ['[main]\nonlynet=i2p\n', true],
  ['main.noprivatebroadcast=0\n', true],
  ['includeconf=peers.conf\n', true],
]) {
  test(`${JSON.stringify(settings)} ${relies ? 'relies' : 'does not rely'} on I2P`, () => {
    const { raw } = bitcoinConfFile.validate(bitcoinConfFile.readData(settings))
    assert.equal(reliesOnI2p(raw), relies)
  })
}

test('clearing Onlynet in the form keeps unlisted networks', () => {
  const conf = bitcoinConfFile.validate(
    bitcoinConfFile.readData('onlynet=onion\nonlynet=cjdns\n'),
  )
  assert.deepEqual(conf.onlynet, ['onion'])
  const text = bitcoinConfFile.writeData({ ...conf, onlynet: [] })
  assert.deepEqual(text.match(/^onlynet=.*$/gm), ['onlynet=cjdns'])
})
