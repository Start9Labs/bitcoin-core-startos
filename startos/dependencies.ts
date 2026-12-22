import { bitcoinConfFile, usesI2p } from './fileModels/bitcoin.conf'
import { i2pdDescription, torDescription } from './manifest/i18n'
import { sdk } from './sdk'

const tor = sdk.Dependency.optional('tor', {
  description: torDescription,
  metadata: {
    title: 'Tor',
    icon: 'https://raw.githubusercontent.com/Start9Labs/tor-startos/65faea17febc739d910e8c26ff4e61f6333487a8/icon.svg',
  },
  kind: 'running',
  // 0.4.9.17:4 is the first Tor with Set Onion Target.
  versionRange: '>=0.4.9.17:4',
  healthChecks: [],
  enabled: async ({ effects }) => {
    const { externalip, onlynet } =
      (await bitcoinConfFile
        .read((b) => ({ externalip: b.raw?.externalip, onlynet: b.onlynet }))
        .const(effects)) ?? {}
    return !!(
      externalip?.some((ip) => ip?.includes('.onion')) ||
      [onlynet ?? []].flat().includes('onion')
    )
  },
})

const i2pd = sdk.Dependency.optional('i2pd', {
  description: i2pdDescription,
  metadata: {
    title: 'I2Pd',
    icon: 'https://raw.githubusercontent.com/Start9Labs/i2pd-startos/ee9a1183591ab057b26db3131e01efab6ef9a3bd/icon.svg',
  },
  kind: 'running',
  // 3.0.0:6 is the first I2Pd with Set Own Address.
  versionRange: '>=3.0.0:6',
  healthChecks: [],
  enabled: async ({ effects }) =>
    !!(await bitcoinConfFile.read(usesI2p).const(effects)),
})

export const dependencies = sdk.Dependencies.of()
  .addDependency(tor)
  .addDependency(i2pd)
