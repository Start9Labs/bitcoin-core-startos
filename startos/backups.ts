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
    .addVolume('i2pd', {
      options: {
        delete: true,
        exclude: [
          // i2pd. router.info is derived from router.keys but kept: restoring keys
          // without it lands i2pd on a "malformed, creating new" path that emits one
          // Identity parse error per netDb entry before it recovers.
          '/data/addressbook/',
          '/data/certificates/',
          '/data/netDb/',
          '/data/peerProfiles/',
          '/data/tags/',
          '/data/i2pd.pid',
        ],
      },
    }),
)
