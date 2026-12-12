import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import {
  collectVerbatimIni,
  i2pControlPort,
  i2pSocksPort,
  i2pUiPort,
  isIniSection,
  readVerbatimIni,
  stringifyVerbatimIni,
} from '../utils'

const iniNumber = z
  .union([z.string().transform(Number), z.number()])
  .pipe(z.number())

const iniBoolean = z.union([
  z.boolean(),
  z
    .string()
    .transform((s) => s.toLowerCase())
    .pipe(
      z.union([
        z.enum(['', '1', 'true', 'yes', 'on']).transform(() => true),
        z.enum(['0', 'false', 'no', 'off']).transform(() => false),
      ]),
    ),
])

const i2pControl = z.looseObject({
  enabled: iniBoolean.catch(true),
  address: z.literal('127.0.0.1').catch('127.0.0.1'),
  port: iniNumber.catch(i2pControlPort),
  password: z.string().catch('itoopie'),
})

export type I2pControlConfig = z.infer<typeof i2pControl>

export const shape = z.looseObject({
  log: z.literal('stdout').catch('stdout'),
  // Enforced, not defaulted: nothing exposes this setting, so a value already
  // on disk would stand forever. `critical` suppressed even bind and startup
  // failures, which is how an unreachable SAM bridge ended up with no trace in
  // the log at all (#261). `warn` is i2pd's own default and carries
  // critical/error/warn; seedFiles merges this file on every init, so existing
  // installs pick it up on update.
  loglevel: z.literal('warn').catch('warn'),
  port: iniNumber.catch(14096),
  ipv4: iniBoolean.catch(true),
  ipv6: iniBoolean.catch(false),
  // 'O' (256 KB/s). The old default 'L' (32 KB/s) is i2pd's lowest
  // class, and in the standalone i2pd package's field experience a class-L
  // router behind home NAT rarely gets its LeaseSet publication confirmed
  // inside its window — the "Publish confirmation was not received" loop —
  // leaving inbound I2P unreliable; that package ships 'O' for the same
  // reason. It costs no traffic here: this is a transit ceiling, and
  // notransit below refuses transit outright. A default only: any valid
  // hand-tuned value — L, O,
  // P, X, or a number in KB/s — survives every merge; the one-time raise
  // of an existing 'L' lives in versions/v30.3_12.ts.
  bandwidth: z.union([z.enum(['L', 'O', 'P', 'X']), iniNumber]).catch('O'),
  share: iniNumber.catch(100),
  // This router exists to carry the node's own Bitcoin traffic, so it relays
  // none for anyone else. i2pd's bandwidth, share and transittunnels limits
  // all cap transit alone, which makes refusing it the only lever that takes
  // relayed traffic to zero — and what makes the 'O' class above free, since
  // advertised capacity it never lends out costs nothing. Relaying is what
  // the standalone i2pd service is for.
  notransit: iniBoolean.catch(true),
  floodfill: iniBoolean.catch(false),
  ntcp2: z
    .looseObject({
      enabled: iniBoolean.catch(true),
      published: iniBoolean.catch(true),
    })
    .catch({ enabled: true, published: true }),
  ssu2: z
    .looseObject({
      enabled: iniBoolean.catch(true),
      published: iniBoolean.catch(true),
    })
    .catch({ enabled: true, published: true }),
  http: z
    .looseObject({
      enabled: iniBoolean.catch(false),
      address: z.string().catch('0.0.0.0'),
      port: iniNumber.catch(i2pUiPort),
      strictheaders: iniBoolean.catch(false),
    })
    .catch({
      enabled: false,
      address: '0.0.0.0',
      port: i2pUiPort,
      strictheaders: false,
    }),
  httpproxy: z
    .looseObject({
      enabled: iniBoolean.catch(false),
    })
    .catch({ enabled: false }),
  // The block-fetch proxy dials .b32.i2p peers through this; it has no I2P
  // transport of its own and Tor cannot resolve them. Loopback-only, so it
  // stays inside the service's network namespace.
  socksproxy: z
    .looseObject({
      enabled: iniBoolean.catch(true),
      address: z.literal('127.0.0.1').catch('127.0.0.1'),
      port: iniNumber.catch(i2pSocksPort),
    })
    .catch({ enabled: true, address: '127.0.0.1', port: i2pSocksPort }),
  sam: z
    .looseObject({
      enabled: iniBoolean.catch(true),
    })
    .catch({ enabled: true }),
  i2pcontrol: i2pControl.catch(() => i2pControl.parse({})),
  upnp: z
    .looseObject({
      enabled: iniBoolean.catch(false),
    })
    .catch({ enabled: false }),
  reseed: z
    .looseObject({
      verify: iniBoolean.catch(true),
    })
    .catch({ verify: true }),
  limits: z
    .looseObject({
      transittunnels: iniNumber.catch(10000),
    })
    .catch({ transittunnels: 10000 }),
})

function parseI2pdConf(text: string): Record<string, unknown> {
  const conf: Record<string, unknown> = Object.create(null)
  const setOption = (key: string, value: unknown) => {
    const dot = key.indexOf('.')
    if (dot < 0) {
      conf[key] = value
    } else {
      const name = key.slice(0, dot)
      const section = conf[name]
      const option = key.slice(dot + 1)
      if (isIniSection(section)) section[option] = value
      else conf[name] = { [option]: value }
    }
  }
  const entries = collectVerbatimIni(readVerbatimIni(text))
  for (const [name, value] of Object.entries(entries)) {
    if (isIniSection(value)) {
      const prefix = name.endsWith('.') ? name : `${name}.`
      for (const [key, option] of Object.entries(value)) {
        setOption(prefix + key, option)
      }
    } else {
      setOption(name, value)
    }
  }
  return conf
}

// I2PControl authenticates with the literal password in the file.
export const i2pdConfFile = FileHelper.raw<z.infer<typeof shape>>(
  {
    base: sdk.volumes.i2pd,
    subpath: '/data/i2pd.conf',
  },
  stringifyVerbatimIni,
  parseI2pdConf,
  (data) => shape.parse(data),
)
