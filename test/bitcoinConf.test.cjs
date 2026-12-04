const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')
const ts = require('typescript')

require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  })
  module._compile(result.outputText, filename)
}

const { bitcoinConfFile } = require('../startos/fileModels/bitcoin.conf.ts')

const readConf = (text) =>
  bitcoinConfFile.validate(bitcoinConfFile.readData(text))

test('retains connect-only mode when the stored peer list is blank', () => {
  const form = readConf('connect=\n')

  assert.deepEqual(form.connectpeer, {
    selection: 'connect',
    value: { peers: [] },
  })
  const rendered = bitcoinConfFile.writeData(form)
  assert.match(rendered, /^connect=0$/m)
  assert.deepEqual(readConf(rendered).connectpeer, form.connectpeer)
})

test('removes inert blank values without changing addnode mode or peers', () => {
  const form = readConf('addnode=\naddnode=192.0.2.10:8333\nblocknotify=\n')
  const rendered = bitcoinConfFile.writeData(form)

  assert.match(rendered, /^addnode=192\.0\.2\.10:8333$/m)
  assert.doesNotMatch(rendered, /^(?:addnode=$|connect=|blocknotify=)/m)
})
