export type CoreConfigValue = string | true

// Core preserves vertical tabs and form feeds in config tokens.
export const coreConfigTrim = (s: string) =>
  s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')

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
