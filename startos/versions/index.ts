import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_29_4_12 } from './v29.4_12'
import { v_29_4_25 } from './v29.4_25'
import { v_29_5_14 } from './v29.5_14'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_29_4_12, v_29_4_25, v_29_5_14],
})
