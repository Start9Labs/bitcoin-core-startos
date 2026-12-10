import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_32_1_9 } from './v32.1_9'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_32_1_9],
})
