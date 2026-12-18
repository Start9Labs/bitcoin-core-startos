import { StringDecoder } from 'node:string_decoder'
import messages from './fatalErrorMessages.json'

/**
 * bitcoind's fatal errors that only a reindex repairs. The Dockerfile fails
 * the image build when a message is missing from the pinned binary.
 */
export type FatalErrorKind = 'corrupt-block' | 'block-database' | 'chainstate'

const FATAL_ERRORS = messages as { message: string; kind: FatalErrorKind }[]

export const matchFatalError = (text: string): FatalErrorKind | null =>
  FATAL_ERRORS.find(({ message }) => text.includes(message))?.kind ?? null

const WINDOW = 4096

/**
 * Returns a chunk handler that passes bitcoind's stderr through unchanged
 * and reports each fatal error it carries.
 */
export const watchFatalErrors = (
  out: { write(data: Buffer | string): unknown },
  onFatal: (kind: FatalErrorKind) => void,
): ((chunk: Buffer | string) => void) => {
  const decoder = new StringDecoder('utf8')
  let window = ''
  return (chunk) => {
    try {
      out.write(chunk)
    } catch {}
    window = (
      window + (typeof chunk === 'string' ? chunk : decoder.write(chunk))
    ).slice(-WINDOW)
    const kind = matchFatalError(window)
    if (kind) {
      window = ''
      onFatal(kind)
    }
  }
}
