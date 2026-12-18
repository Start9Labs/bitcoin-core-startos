import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchFatalError, watchFatalErrors } from '../startos/fatalErrors'

const CORRUPT_BLOCK =
  'Error: A fatal internal error occurred, see debug.log for details: Corrupt block found indicating potential hardware failure.\n'
const GENERIC_REINDEX_ADVICE =
  'Please restart with -reindex or -reindex-chainstate to recover.\n'
const REPLAY_FAILURE =
  'Error: Unable to replay blocks. You will need to rebuild the database using -reindex-chainstate..\n'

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
      'Error: Corrupted block database detected.\n' + GENERIC_REINDEX_ADVICE,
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
    matchFatalError(REPLAY_FAILURE + GENERIC_REINDEX_ADVICE),
    'chainstate',
  )
})

test('recognizes Core rejecting a chainstate rebuild on a pruned node', () => {
  assert.equal(
    matchFatalError(
      'Error: Prune mode is incompatible with -reindex-chainstate. Use full -reindex instead.\n',
    ),
    'pruned-chainstate',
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

test('does not require a reindex for a clock error despite generic recovery advice', () => {
  assert.equal(
    matchFatalError(
      "Error: The block database contains a block which appears to be from the future. This may be due to your computer's date and time being set incorrectly. Only rebuild the block database if you are sure that your computer's date and time are correct.\n" +
        GENERIC_REINDEX_ADVICE,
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

test('ignores generic reindex advice in a separate chunk', () => {
  const found: string[] = []
  const tap = watchFatalErrors({ write: () => {} }, (kind) => found.push(kind))
  tap(REPLAY_FAILURE)
  tap(GENERIC_REINDEX_ADVICE)
  assert.deepEqual(found, ['chainstate'])
})

test('finds a diagnostic followed by a large stderr burst', () => {
  const found: string[] = []
  const tap = watchFatalErrors({ write: () => {} }, (kind) => found.push(kind))
  tap(Buffer.from(CORRUPT_BLOCK + 'unrelated output\n'.repeat(512)))
  assert.deepEqual(found, ['corrupt-block'])
})
