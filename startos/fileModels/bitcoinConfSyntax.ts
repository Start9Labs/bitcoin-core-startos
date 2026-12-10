const trimIniWhitespace = (s: string) =>
  s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')

export type VerbatimIniEntry = readonly [
  section: string | undefined,
  key: string,
  value: string,
]

/** Reads INI entries in file order, keeping quotes and escapes literal. */
export function* readVerbatimIni(text: string): Generator<VerbatimIniEntry> {
  let section: string | undefined
  for (const line of text.split('\n')) {
    const entry = trimIniWhitespace(line.split('#')[0])
    if (entry.startsWith('[') && entry.endsWith(']')) {
      section = entry.slice(1, -1)
      continue
    }
    const eq = entry.indexOf('=')
    if (eq !== -1) {
      yield [
        section,
        trimIniWhitespace(entry.slice(0, eq)),
        trimIniWhitespace(entry.slice(eq + 1)),
      ]
    }
  }
}

export type CoreConfigValue = string | true

// Core uses zero when an integer setting has no decimal prefix.
export const coreConfigInteger = (value: string) =>
  Number(/^[ \t\r\n\v\f]*([+-]?\d+)/.exec(value)?.[1] ?? 0)

export const coreConfigBoolean = (value: string) =>
  value === '' || !!coreConfigInteger(value)

export function coreConfigOption(key: string) {
  const negated = key.startsWith('no')
  return { name: negated ? key.slice(2) : key, negated }
}

export function appendCoreConfigValue(
  values: CoreConfigValue[],
  value: string,
  negated: boolean,
) {
  if (!negated) values.push(value)
  else if (coreConfigBoolean(value)) values.length = 0
  // Core treats double negation as the literal value "1".
  else values.push(true)
}
