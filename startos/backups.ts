import { sdk } from './sdk'
import { snapshotDownloadDir } from './utils'
import { assertWalletsOutside, oldChainstateDir } from './walletLayout'

const excludedDataDirs = [
  'blocks',
  'chainstate',
  oldChainstateDir,
  'chainstate_snapshot',
  'indexes',
  snapshotDownloadDir,
]

export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('main')
    .setOptions({
      exclude: [...excludedDataDirs.map((dir) => `/${dir}/`), '/.cookie'],
    })
    .setPreBackup(() =>
      assertWalletsOutside(sdk.volumes.main.path, excludedDataDirs),
    )
    // Older backup images fail to restore without this directory.
    .addVolume('i2pd', { options: { delete: false, exclude: ['/*'] } }),
)
