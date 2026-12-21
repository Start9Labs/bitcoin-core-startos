import { actions } from '../actions'
import { retireChainstateTaskOnPrune } from '../actions/reindexChainstate'
import { restoreInit } from '../backups'
import { dependencies } from '../dependencies'
import { versionGraph } from '../versions'
import { setInterfaces } from '../interfaces'
import { sdk } from '../sdk'
import { leaveBundledI2p, ownI2pAddress } from './i2p'
import { onionTarget } from './onionTarget'
import { reattachPeerOnions, retireLegacyPeerPort } from './reattachPeerOnions'
import { seedFiles } from './seedFiles'
import { watchHosts } from './watchHosts'

export const init = sdk.setupInit(
  restoreInit,
  versionGraph,
  seedFiles,
  leaveBundledI2p,
  setInterfaces,
  actions,
  retireChainstateTaskOnPrune,
  dependencies,
  watchHosts,
  retireLegacyPeerPort,
  reattachPeerOnions,
  onionTarget,
  ownI2pAddress,
)

export const uninit = sdk.setupUninit(versionGraph, onionTarget, ownI2pAddress)
