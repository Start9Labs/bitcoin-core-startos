import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_30_3_12 } from './v30.3_12'
import { v_30_3_25 } from './v30.3_25'
import { v_30_5_8 } from './v30.5_8'
import { v_30_5_9 } from './v30.5_9'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_30_3_12, v_30_3_25, v_30_5_8, v_30_5_9],
})
