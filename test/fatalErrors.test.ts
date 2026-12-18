// Run with: npm test  (tsx --test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchFatalError, watchFatalErrors } from '../startos/fatalErrors'

// bitcoind's stderr, verbatim from a field export (Bitcoin Core 32.1).
const CORRUPT_BLOCK =
  'Error: A fatal internal error occurred, see debug.log for details: Corrupt block found indicating potential hardware failure.\n'

test('classifies each fatal error by the reindex it needs', () => {
  assert.equal(matchFatalError(CORRUPT_BLOCK), 'corrupt-block')
  assert.equal(
    matchFatalError(
      'Error: A fatal internal error occurred, see debug.log for details: Failed to read block.\n',
    ),
    'block-database',
  )
  assert.equal(
    matchFatalError(
      'Error: Corrupted block database detected.\nPlease restart with -reindex or -reindex-chainstate to recover.\n',
    ),
    'block-database',
  )
  assert.equal(
    matchFatalError(
      'Error: Unsupported chainstate database format found. Please restart with -reindex-chainstate. This will rebuild the chainstate database.\n',
    ),
    'chainstate',
  )
  assert.equal(
    matchFatalError(
      'Error: Unable to replay blocks. You will need to rebuild the database using -reindex-chainstate.\n',
    ),
    'chainstate',
  )
})

test('ignores other errors', () => {
  assert.equal(
    matchFatalError(
      "Error: Couldn't listen: Receive interrupted (received 0 bytes without terminator before that)\n",
    ),
    null,
  )
})

test('passes output through unchanged and reports a message split across chunks', () => {
  let written = ''
  const found: string[] = []
  const tap = watchFatalErrors(
    { write: (d) => (written += d.toString()) },
    (kind) => found.push(kind),
  )
  const cut = 70
  tap(Buffer.from(CORRUPT_BLOCK.slice(0, cut)))
  assert.deepEqual(found, [])
  tap(Buffer.from(CORRUPT_BLOCK.slice(cut)))
  assert.equal(written, CORRUPT_BLOCK)
  assert.deepEqual(found, ['corrupt-block'])
  tap('unrelated output\n')
  assert.deepEqual(found, ['corrupt-block'])
})
