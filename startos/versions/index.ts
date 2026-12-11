import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_28_4_25 } from './v28.4_25'
import { v_28_4_38 } from './v28.4_38'
import { v_28_4_52 } from './v28.4_52'
import { v_28_4_53 } from './v28.4_53'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_28_4_25, v_28_4_38, v_28_4_52, v_28_4_53],
})
