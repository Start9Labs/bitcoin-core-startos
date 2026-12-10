import { generatedMainExcludes } from './backups/excludes'
import { storeJson } from './fileModels/store.json'
import { sdk } from './sdk'
import { rpccookiefile, snapshotDownloadSubpath } from './utils'

const mainExcludes = [
  '/blocks/',
  '/chainstate/',
  '/chainstate.old/',
  '/indexes/',
  `/${rpccookiefile}`,
]

export const { createBackup, restoreInit } = sdk.setupBackups(async () => {
  const backups = sdk.Backups.ofVolumes('main')
    .setOptions({ exclude: mainExcludes })
    .setPostRestore(async (effects) => {
      // Restore carries neither chainstate nor its sync status.
      await storeJson.merge(effects, {
        snapshotInUse: false,
        fullySynced: false,
      })
    })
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
    })

  return backups.setPreBackup(async () => {
    const generated = await generatedMainExcludes(
      sdk.volumes.main.path,
      snapshotDownloadSubpath,
    )
    backups.setBackupOptions({ exclude: [...mainExcludes, ...generated] })
  })
})
