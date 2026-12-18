import { StringDecoder } from 'node:string_decoder'
import messages from './fatalErrorMessages.json'

/** bitcoind diagnostics that warrant a blocking reindex task. */
export type FatalErrorKind =
  | 'corrupt-block'
  | 'block-database'
  | 'chainstate'
  | 'pruned-chainstate'

// Generic recovery advice does not establish that a reindex is needed.
const FATAL_ERRORS = messages as { message: string; kind: FatalErrorKind }[]
const MAX_PARTIAL_LENGTH = Math.max(
  ...FATAL_ERRORS.map(({ message }) => message.length - 1),
)

export const matchFatalError = (text: string): FatalErrorKind | null =>
  FATAL_ERRORS.find(({ message }) => text.includes(message))?.kind ?? null

/** Forwards stderr unchanged and reports at most one diagnostic per chunk. */
export const watchFatalErrors = (
  out: { write(data: Buffer | string): unknown },
  onFatal: (kind: FatalErrorKind) => void,
): ((chunk: Buffer | string) => void) => {
  const decoder = new StringDecoder('utf8')
  let carry = ''
  return (chunk) => {
    try {
      out.write(chunk)
    } catch {}
    const chunkText = typeof chunk === 'string' ? chunk : decoder.write(chunk)
    const text = carry + chunkText
    const kind = matchFatalError(text)
    carry = kind ? '' : text.slice(-MAX_PARTIAL_LENGTH)
    if (kind) onFatal(kind)
  }
}
