import { setupManifest } from '@start9labs/start-sdk'
import { i2pMoved, long, short } from './i18n'

export const manifest = setupManifest({
  id: 'bitcoind',
  title: 'Bitcoin Core',
  license: 'MIT',
  donationUrl: null,
  packageRepo: 'https://github.com/Start9Labs/bitcoin-core-startos/tree/29.x',
  upstreamRepo: 'https://github.com/bitcoin/bitcoin',
  marketingUrl: 'https://bitcoincore.org/',
  description: { short, long },
  preDownloadAlert: {
    message: i2pMoved,
    // Every revision, on any line, that still bundles the I2P router.
    when: {
      sourceVersion:
        '<28.4:58 || (>=29.0:0 && <29.5:20) || (>=30.0:0 && <30.5:14) || (>=31.0:0 && <31.3:14) || (>=32.0:0 && <32.1:15)',
    },
  },
  // No daemon mounts i2pd: rollbacks and older backups still need it.
  volumes: ['main', 'i2pd', 'public'],
  images: {
    bitcoind: {
      source: {
        dockerBuild: {
          buildArgs: {
            VERSION: '29.5',
          },
        },
      },
      arch: ['x86_64', 'aarch64', 'riscv64'],
    },
    proxy: {
      source: {
        dockerTag: 'ghcr.io/start9labs/btc-rpc-proxy:v0.8.5',
      },
      arch: ['x86_64', 'aarch64', 'riscv64'],
    },
    python: {
      source: {
        dockerTag: 'python:3.15.2-alpine',
      },
      arch: ['x86_64', 'aarch64', 'riscv64'],
    },
  },
})
