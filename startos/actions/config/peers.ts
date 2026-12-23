import {
  bitcoinConfFile,
  fullConfigSpec,
  reconcileOnlynet,
} from '../../fileModels/bitcoin.conf'
import { rememberStandaloneI2p } from '../../fileModels/store.json'
import { sdk } from '../../sdk'
import { i2PSamAddress } from '../../utils'

import { i18n } from '../../i18n'

const { Value, Variants, InputSpec } = sdk

const peerSpec = fullConfigSpec
  .filter({
    onlynet: true,
    v2transport: true,
    privatebroadcast: true,
    connectpeer: true,
    maxconnections: true,
  })
  .add({
    i2psam: Value.union({
      name: i18n('I2P'),
      description: i18n(
        '- Enabled: Bitcoin also reaches peers over I2P, through the I2Pd service.\n- Disabled: no I2P connections.',
      ),
      default: 'disabled',
      variants: Variants.of({
        disabled: {
          name: i18n('Disabled'),
          spec: InputSpec.of({}),
        },
        enabled: {
          name: i18n('Enabled'),
          spec: InputSpec.of({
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
  })

const i2pSpec = peerSpec.filter({ i2psam: true })

const isI2pOnlyPrefill = (prefill: unknown) =>
  typeof prefill === 'object' &&
  prefill !== null &&
  Object.hasOwn(prefill, 'i2psam') &&
  Object.keys(prefill).length === 1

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
  async ({ prefill }) => (isI2pOnlyPrefill(prefill) ? i2pSpec : peerSpec),

  // optionally pre-fill the input form
  async ({ prefill }) => {
    // StartOS applies prefill only to controls in the initial union variant.
    if (isI2pOnlyPrefill(prefill)) return prefill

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
    const enabled = i2psam.selection === 'enabled'
    // Unsubmitted peer fields are validation context, not part of the patch.
    const conf = { ...(await bitcoinConfFile.read().once()), ...confInput }
    const { onlynet, keepI2p } = reconcileOnlynet(conf, enabled)

    // Returning a result completes the task even without a write.
    if (keepI2p) {
      throw new Error(
        i18n(
          'Onlynet is restricted to i2p, so disabling I2P would leave the node with no way to connect at all. Add another network to Onlynet first, or leave I2P enabled.',
        ),
      )
    }

    if (conf.privatebroadcast) {
      if (conf.connectpeer?.selection === 'connect') {
        throw new Error(
          i18n(
            'Bitcoin refuses to start with both Private Broadcast and Connect Peer set to Connect. Private broadcast opens its own connections to randomly chosen Tor or I2P peers, which Connect forbids. Choose Add Node instead, or turn off Private Broadcast.',
          ),
        )
      }
      if (
        onlynet.length &&
        !onlynet.includes('onion') &&
        !onlynet.includes('i2p')
      ) {
        throw new Error(
          i18n(
            'Bitcoin refuses to start with Private Broadcast enabled while Onlynet excludes both Tor and I2P. Add onion to Onlynet, add i2p with I2P enabled, or turn off Private Broadcast.',
          ),
        )
      }
    }

    if (enabled) await rememberStandaloneI2p(effects)
    await bitcoinConfFile.merge(effects, {
      raw: {
        i2psam: enabled ? i2PSamAddress : undefined,
        i2pacceptincoming: enabled && i2psam.value.i2pacceptincoming,
      },
      ...confInput,
    })
  },
)
