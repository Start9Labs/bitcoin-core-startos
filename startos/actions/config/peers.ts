import { bitcoinConfFile, fullConfigSpec } from '../../fileModels/bitcoin.conf'
import { rememberStandaloneI2p } from '../../fileModels/store.json'
import { sdk } from '../../sdk'
import { i2PSamAddress } from '../../utils'

import { i18n } from '../../i18n'

const { Value, Variants, InputSpec } = sdk

export const peerConfig = sdk.Action.withInput(
  // id
  'peers-config',

  // metadata
  async () => ({
    name: i18n('Peer Settings'),
    description: i18n('Edit the Peer settings in bitcoin.conf'),
    warning: null,
    allowedStatuses: 'any',
    group: i18n('Configuration'),
    visibility: 'enabled',
  }),

  // form input specification
  fullConfigSpec
    .filter({
      onlynet: true,
      v2transport: true,
      privatebroadcast: true,
      i2psam: true,
      connectpeer: true,
      maxconnections: true,
    })
    .add({
      i2psam: Value.union({
        name: i18n('I2P'),
        description: i18n(
          '- Enabled: Bitcoin also reaches peers over I2P, through the I2Pd service.\n- Disabled: no I2P connections, and i2p is dropped from Onlynet.',
        ),
        default: 'disabled',
        variants: Variants.of({
          disabled: {
            name: i18n('Disabled'),
            spec: InputSpec.of({}),
          },
          enabled: {
            name: i18n('Enabled'),
            spec: sdk.InputSpec.of({
              i2pacceptincoming: Value.toggle({
                name: i18n('Accept Incoming I2P Connections'),
                description: i18n(
                  'Let other I2P nodes connect to yours, which helps the network. Off, your node only makes outbound I2P connections.',
                ),
                default: true,
              }),
            }),
          },
        }),
      }),
    }),

  // optionally pre-fill the input form
  async () => {
    const bitcoinConf = await bitcoinConfFile.read().once()

    if (!bitcoinConf?.raw) return {}

    const { i2psam, i2pacceptincoming } = bitcoinConf.raw

    return {
      ...bitcoinConf,
      i2psam:
        i2psam === undefined
          ? { selection: 'disabled' as const, value: {} }
          : {
              selection: 'enabled' as const,
              value: {
                i2pacceptincoming: i2pacceptincoming ?? true,
              },
            },
    }
  },

  // the execution function
  async ({ effects, input }) => {
    const { i2psam, ...confInput } = input

    // Dropping i2p is only safe while another network survives it, so the one
    // combination the file model cannot reconcile is refused here instead.
    if (
      i2psam.selection === 'disabled' &&
      confInput.onlynet.length > 0 &&
      confInput.onlynet.every((n) => n === 'i2p')
    ) {
      return {
        version: '1',
        title: i18n('Invalid Peer Settings'),
        message: i18n(
          'Onlynet is restricted to i2p, so disabling I2P would leave the node with no way to connect at all. Add another network to Onlynet first, or leave I2P enabled.',
        ),
        result: null,
      }
    }

    const { privatebroadcast, connectpeer } = confInput

    // Onlynet as the file model will write it: i2p is dropped when I2P
    // is off, and losing it is what can leave private broadcast with no
    // transport at all.
    const onlynet =
      i2psam.selection === 'enabled'
        ? confInput.onlynet
        : confInput.onlynet.filter((n) => n !== 'i2p')

    const conflict = !privatebroadcast
      ? null
      : connectpeer.selection === 'connect'
        ? i18n(
            'Bitcoin refuses to start with both Private Broadcast and Connect Peer set to Connect. Private broadcast opens its own connections to randomly chosen Tor or I2P peers, which Connect forbids. Choose Add Node instead, or turn off Private Broadcast.',
          )
        : onlynet.length &&
            !onlynet.includes('onion') &&
            !onlynet.includes('i2p')
          ? i18n(
              'Bitcoin refuses to start with Private Broadcast enabled while Onlynet excludes both Tor and I2P. Add onion to Onlynet, add i2p with I2P enabled, or turn off Private Broadcast.',
            )
          : null

    if (conflict) {
      return {
        version: '1',
        title: i18n('Invalid Peer Settings'),
        message: conflict,
        result: null,
      }
    }

    if (i2psam.selection === 'enabled') await rememberStandaloneI2p(effects)
    await bitcoinConfFile.merge(effects, {
      raw: {
        i2psam: i2psam.selection === 'enabled' ? i2PSamAddress : undefined,
        i2pacceptincoming:
          i2psam.selection === 'enabled' && i2psam.value.i2pacceptincoming,
      },
      ...confInput,
    })
  },
)
