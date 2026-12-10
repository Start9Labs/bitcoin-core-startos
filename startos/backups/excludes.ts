import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const snapshotDir = 'chainstate_snapshot'
const snapshotDbFile =
  /^(?:base_blockhash|CURRENT|LOCK|LOG(?:\.old)?|MANIFEST-\d+|\d+\.(?:ldb|sst|log|dbtmp))$/
const mempoolFile = 'mempool.dat'

function ignoreMissing(error: NodeJS.ErrnoException): undefined {
  if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
  return undefined
}

/** Excludes generated data without excluding same-named wallet directories. */
export async function generatedMainExcludes(
  root: string,
  snapshotDownloadSubpath: string,
): Promise<string[]> {
  const files = [
    'debug.log',
    mempoolFile,
    `${mempoolFile}.new`,
    snapshotDownloadSubpath,
  ]
  const excludes: string[] = []
  for (const file of files) {
    const entry = await lstat(join(root, file)).catch(ignoreMissing)
    if (!entry || entry.isFile()) excludes.push(`/${file}`)
  }

  const directory = join(root, snapshotDir)
  const info = await lstat(directory).catch(ignoreMissing)
  if (!info?.isDirectory()) return excludes

  const entries = await readdir(directory, { withFileTypes: true }).catch(
    ignoreMissing,
  )
  if (!entries) return excludes
  const generated = entries.filter(
    (entry) => entry.isFile() && snapshotDbFile.test(entry.name),
  )
  if (generated.length && generated.length === entries.length) {
    return [...excludes, `/${snapshotDir}/`]
  }
  return excludes.concat(generated.map(({ name }) => `/${snapshotDir}/${name}`))
}
