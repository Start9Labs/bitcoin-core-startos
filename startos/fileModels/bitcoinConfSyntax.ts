export type CoreConfigValue = string | true

type ConfigLine = { section: string } | { key: string; value: string }

export function* bitcoinConfLines(text: string): Generator<ConfigLine> {
  // Core preserves vertical tabs and form feeds in config tokens.
  const trim = (s: string) => s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  for (const line of text.split('\n')) {
    const entry = trim(line.split('#')[0])
    if (entry.startsWith('[') && entry.endsWith(']')) {
      yield { section: entry.slice(1, -1) }
      continue
    }
    const eq = entry.indexOf('=')
    if (eq !== -1) {
      yield { key: trim(entry.slice(0, eq)), value: trim(entry.slice(eq + 1)) }
    }
  }
}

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
