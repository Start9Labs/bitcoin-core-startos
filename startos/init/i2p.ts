import { setupOwnI2pAddress } from 'i2pd-startos/startos/ownAddress'
import { peerConfig } from '../actions/config/peers'
import { bitcoinConfFile, usesI2p } from '../fileModels/bitcoin.conf'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { bundledI2pSam, i2pSam, peerHostId, peerPortInternal } from '../utils'

// Runs on every init rather than in a migration: a node arriving from another
// flavor or line can still name the router this package used to bundle.
export const leaveBundledI2p = sdk.setupOnInit(async (effects) => {
  await sdk.MultiHost.of(effects, 'i2p-console').retire()

  const conf = await bitcoinConfFile.read().once()
  if (conf?.raw?.i2psam !== bundledI2pSam) return

  const keep =
    [conf.onlynet ?? []].flat().includes('i2p') ||
    (await sdk.getInstalledPackages(effects)).includes('i2pd')
  await bitcoinConfFile.merge(effects, {
    raw: { i2psam: keep ? i2pSam : undefined },
  })
  if (keep) return

  await sdk.action.createOwnTask(effects, peerConfig, 'optional', {
    input: {
      kind: 'partial',
      accept: [],
      set: {
        i2psam: {
          selection: 'enabled',
          value: { i2pacceptincoming: conf.raw.i2pacceptincoming ?? true },
        },
      },
    },
    reason: i18n(
      'I2P now runs in the separate I2Pd service, so it is off until you turn it on again. Your node keeps its I2P address. Dismiss this if you do not need I2P.',
    ),
  })
})

export const ownI2pAddress = setupOwnI2pAddress(sdk, {
  hostId: peerHostId,
  internalPort: peerPortInternal,
  hostname: {
    const: async (effects) => {
      const accepts = await bitcoinConfFile
        .read((c) => usesI2p(c) && c.raw?.i2pacceptincoming !== false)
        .const(effects)
      const address = await storeJson.read((s) => s.i2pAddress).const(effects)
      return (accepts && address) || null
    },
  },
})
