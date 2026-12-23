# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Multi-branch package.** Each upstream major line lives on its own branch, checked out as a git worktree under the parent directory — `git worktree list` enumerates them. Consider every maintained worktree for any change, not just the one you are in. Release notes may legitimately differ per branch; structural changes should not.
- **Package id is `bitcoind`, not `bitcoin-core`.** The repo and directory are named after the flavor, but `effects` calls, dependents, and `start-cli` all take `bitcoind`.
- **`startos/utils.ts`, `startos/manifest`, and the action ids are a public API.** Sibling packages import host ids and ports from `utils` (`rpcHostId`, `rpcPort`, `peerLocalHostId`, `peerPortLocal`, `zmqHostId`, the zmq ports, `rpccookiefile`, and the dependent volume `rpcVolumeId` with `rpcCookieName` and `rpcPruneName`), and several drive `autoconfig` by id. Renaming or moving one breaks their builds or their tasks — grep both registries before you do.
- **`store.json` stays `z.looseObject`.** All bitcoind flavors share one store, and a strict shape would discard another flavor's pending state on a switch.
- **`fullConfigSpec` has three hand-maintained halves and no exhaustiveness check.** A new setting must be added to `shape`, `fileToForm`, and `formToFile` in `startos/fileModels/bitcoin.conf.ts` — TypeScript will not tell you one is missing. Then select it in one of the four config actions' `filter({…})`; a field no action selects is unreachable from the UI.
- **Keep `bitcoin.conf` on its own verbatim writer, never `FileHelper.ini`** — the `ini` writer quotes any value containing `=` or starting with `[` and escapes `;` and `#`, and bitcoind keeps the quotes and backslashes. Give a new text field `confValuePattern`: the writer omits a value holding `#` or a line break.
- **`setInterfaces` must not drop RPC and peer along with the conf.** Only the ZMQ binding reads `bitcoin.conf`; an early return on a null read de-exports every interface, and every dependent that watches this host sees them all vanish at once. A torn write is a real way to read null (Start9Labs/start-technologies#3668).
- **Never export an interface on the `zmq`, `rpc-local`, or `peer-local` hosts.** Exporting one puts the binding on the LAN by default, and none of the three may reach it (unauthenticated REST and ZeroMQ, whitelisted p2p); dependents resolve them with `getBridgeAddress`, which needs no interface.
