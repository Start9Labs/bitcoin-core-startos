export function* readVerbatimIni(
  text: string,
  trim: (value: string) => string,
) {
  let section: string | null = null
  for (const line of text.split('\n')) {
    const entry = trim(line.split('#', 1)[0])
    if (entry.startsWith('[') && entry.endsWith(']')) {
      section = entry.slice(1, -1)
      continue
    }
    const eq = entry.indexOf('=')
    if (eq === -1) continue
    yield {
      section,
      key: trim(entry.slice(0, eq)),
      value: trim(entry.slice(eq + 1)),
    }
  }
}

export function writeVerbatimIni(
  conf: Record<string, unknown>,
  section?: string,
): string {
  const isSection = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v)
  let text = ''
  for (const [key, value] of Object.entries(conf))
    if (value !== undefined && !isSection(value))
      for (const v of [value].flat().map(String))
        // Values cannot contain a line break or the # comment delimiter.
        if (!/[#\r\n]/.test(v)) text += `${key}=${v}\n`
  if (section && text) text = `[${section}]\n${text}`
  for (const [key, value] of Object.entries(conf))
    if (isSection(value)) {
      const child = writeVerbatimIni(value, section ? `${section}.${key}` : key)
      text += text && child ? `\n${child}` : child
    }
  return text
}
