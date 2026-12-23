<p align="center">
  <img src="icon.svg" alt="Bitcoin Core Logo" width="21%">
</p>

# Bitcoin Core on StartOS

> Everything not listed in this document should behave the same as upstream
> Bitcoin Core. If a feature, setting, or behavior is not mentioned here, the
> upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

[Bitcoin Core](https://github.com/bitcoin/bitcoin) is the reference implementation of the Bitcoin protocol. This package runs it as a full node with an RPC proxy in front of it that, when the node is pruned, fetches missing blocks from the p2p network, so a dependent service that reads blocks over the RPC sees an archival node either way.

- **Upstream repo:** <https://github.com/bitcoin/bitcoin>
- **Wrapper repo:** <https://github.com/Start9Labs/bitcoin-core-startos>

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

The node binary does not come from a registry. The repo's own `Dockerfile` downloads the upstream Guix-built release tarball from `bitcoincore.org`, verifies it, and copies `bitcoind`, `bitcoin-cli`, and `libexec/bitcoin-node` onto a slim Debian base. Three registry images run alongside it.

| Property      | Value                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Image         | Built from `Dockerfile` — upstream Guix release binaries on `debian:stable-slim`                                                   |
| Architectures | x86_64, aarch64, riscv64                                                                                                           |
| Entrypoint    | `bitcoind`, or `/opt/bitcoin/libexec/bitcoin-node` when IPC is enabled                                                             |
| Environment   | `MALLOC_ARENA_MAX=1` for the node daemon (Core's `doc/reduce-memory.md`), on starts with `fullySynced` set, which a reindex clears |

Verification is a signer quorum rather than a single trusted key: `SHA256SUMS.asc` must carry good signatures from a quorum of **distinct** signers holding keys committed under `assets/release-keys/`, counted by primary fingerprint so that one signer's subkeys cannot vote twice, and the keyring is asserted equal to the pinned set so a stray key cannot join the count. Only then is the tarball checked against `SHA256SUMS`. The runtime image adds `curl` (the snapshot download shells out to it), `jq`, `yq`, `tini`, and `e2fsprogs`.

| Subcontainer   | Image                   | Lifetime             | Purpose                                                                                                                                                                                                                                    |
| -------------- | ----------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bitcoind-sub` | built locally           | the running service  | The `bitcoind` daemon — this is the one to `attach` to                                                                                                                                                                                     |
| `proxy-sub`    | `btc-rpc-proxy`         | always               | Serves JSON-RPC on 8332; fetches pruned blocks over p2p                                                                                                                                                                                    |
| _temporaries_  | built locally, `python` | seconds to hours     | One per action that shells out — `assumeutxo`, `delete-peers`, `delete-txindex`, `delete-coinstatsindex`, `delete-blockfilter`, `getnetworkinfo`, `getblockchaininfo`, and `rpc-auth-generator` (the `python` image, running `rpcauth.py`) |

Four oneshots bracket the daemons. `nocow` sets the btrfs no-COW attribute across the data directory and removes a stale IPC socket, and `clean-chainstate-old` removes retired chainstate at the data root and in Core's network subdirectories, never in `wallets/`. Both must finish before `bitcoind` starts. `synced-true` runs after it, and is described under [Installation and First-Run Flow](#installation-and-first-run-flow). `publish-rpc` also runs each time `bitcoind` becomes ready, copying the cookie and the `prune` setting to the `public` volume for dependents.

## Volume and Data Layout

Three volumes. Everything Bitcoin Core writes lives in one, dependents read another, and nothing running uses the third.

| Volume   | Mount Point      | Purpose                                                                                                                                          |
| -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `main`   | `/root/.bitcoin` | The bitcoind data directory — `bitcoin.conf`, `blocks/`, `chainstate/`, `indexes/`, `wallets/`, `peers.dat`, the RPC `.cookie`, and `store.json` |
| `i2pd` | — | The router earlier releases bundled. No daemon mounts it; a rollback uses it again |
| `public` | —                | Copies of the RPC cookie (`.cookie`) and the `prune` setting for dependents. Not mounted by bitcoind; not backed up                              |

**Dependents mount the `public` volume (`rpcVolumeId`), never `main`**, which holds the wallets. `publish-rpc` writes `.cookie` (`rpcCookieName`, mode 0600) and `prune` (`rpcPruneName`, bitcoind's `prune` setting, `0` when unpruned) each time `bitcoind` becomes ready, each through a temp file and a rename; the published cookie is removed at the start of every run, so its absence means Bitcoin is down. Mount the volume, never a file in it: a file mount keeps the copy of the start it was made on.

`store.json` sits inside the bitcoind data directory rather than on a volume of its own; it holds StartOS-side state, not upstream configuration. The Download UTXO Snapshot action additionally mounts the `main` volume's `tmp` subdirectory at `/tmp` inside its own subcontainer, so a part-downloaded snapshot occupies the data volume rather than container storage.

## File Models

Two models, and ownership is decided per key rather than per file: some keys are enforced on every write, some are seeded once and then yours, and one is derived from the addresses StartOS has published.

| File                          | Format | Modelled                  | Written by                                                                                                      |
| ----------------------------- | ------ | ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/root/.bitcoin/bitcoin.conf` | INI    | Yes — `FileHelper.string` | Install, every init, the four config actions, the RPC-user actions, `watchHosts`, and the `synced-true` oneshot |
| `/root/.bitcoin/store.json`   | JSON   | Yes — `FileHelper.json`   | Install, every init, `main`, and several actions                                                                |

**A key the package does not model is left alone.** Both models parse loosely, so a setting you add by hand that the schema does not declare rides through every rewrite untouched. Everything below concerns the keys the package _does_ declare.

### bitcoin.conf

**Enforced** — rewritten to a fixed value whenever the package writes the file: `rpcbind`, `rpcallowip`, `rpccookiefile`, `rest`, `listen`, `discover`, `bind`, and `whitebind`, all constants. `rest` stays on for dependents on the `rpc-local` binding (see Network Access and Interfaces). `discover=0` keeps bitcoind from announcing the IP its peers see it at, which it would pair with the container port 58333 rather than the host's 8333; the node advertises a clearnet address only through `externalip`, which carries the published port. `rpcuser`, `rpcpassword`, `mempoolfullrbf`, and `consensusrules` are modelled as "must be absent", so a value on disk is discarded on the next write rather than honoured. The last of those is a Bitcoin Knots (RDTS) key this build does not understand and logs `Ignoring unknown configuration value` for on every start.

**Seeded at install and then yours.** Install overrides these and nothing else:

| Key                                                                                  | Upstream default                                       | Seeded value                                     | Why                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------ | -------------------------------------- |
| `zmqpubrawblock`, `zmqpubhashblock`, `zmqpubrawtx`, `zmqpubhashtx`, `zmqpubsequence` | off                                                    | ports 28332 (block) and 28333 (transaction)      | Dependent services subscribe to them   |
| `blockfilterindex`                                                                   | off                                                    | `basic`                                          | Dependents need BIP158 filters         |
| `dbcache`                                                                            | 1024 MiB with at least 4 GiB of RAM, 450 MiB otherwise | 25% of system RAM, capped at 5120 MiB            | Faster initial sync                    |
| `dbbatchsize`                                                                        | 16 MiB                                                 | Scaled to system RAM, between 16 and 32 MiB      | Faster initial sync                    |
| `prune`                                                                              | 0 (archival)                                           | The 550 MiB floor, on disks below roughly 900 GB | Fit the chain to the disk              |
| `assumevalid`                                                                        | A hash built into the binary                           | A hash pinned by this package                    | —                                      |

These are starting points, not assertions: nothing re-imposes them, so changing one in the config forms sticks. The two sync-boost values are the exception, and they are removed rather than re-asserted — see below.

**`i2psam` records whether I2P is on.** It is absent on a new install. Peer Settings writes `127.0.0.1:7656` when I2P is enabled, which older releases and flavors can read on a switch.

**Defaulted on every write**: `rpcmaxconnections` is written as 64 (upstream: 16) when the main file supplies neither a limit nor a negation, so an update brings an unconfigured install to 64 as well; a value set in RPC Settings sticks. bitcoind stops accepting RPC and REST clients at this limit, and idle keep-alive connections hold their slots until `rpcservertimeout`, so a dependent that pools connections — Electrs keeps one per CPU thread — can otherwise lock out every other client, the health checks included, with nothing logged.

**Derived**: `externalip` is written by `watchHosts` from the addresses actually published on the peer interface — onion addresses contributed by the Tor plugin, plus public IPv4 — and re-asserted whenever that list changes. Editing it by hand does not stick.

**Cleared automatically**: `dbcache` and `dbbatchsize` are an initial-sync boost. The `synced-true` oneshot deletes both keys from the file when sync completes — after background validation, on a node bootstrapped from a snapshot — freeing the RAM. Set them again afterwards if you want the larger values permanently.

Two timing details decide when a hand edit is corrected. The enforced keys are repaired whenever the package writes the file **at all** — every init (install, update, restore) and every config action — but not on a plain restart, so an edit can survive until one of those happens. And because `main` watches the whole parsed file, any write that actually changes a value restarts the service; a form submitted unchanged is not written and does not restart.

Three values are coerced rather than enforced: a `prune` target above 1 and below 550 MiB is raised to the floor (`prune=1` selects manual pruning), a `maxconnections` below 53 is raised to 53, and `i2p` is dropped from `onlynet` while `i2psam` is absent, because bitcoind refuses to start restricted to a network it has no proxy for. An empty `onlynet` list allows automatic outbound connections to any network. When `i2p` is the only entry, the file model restores `i2psam` rather than emptying the list. Onlynet does not restrict inbound or manual connections. `onlynet` is also the one field whose invalid values are not repaired — an entry the package does not offer, `cjdns` or a typo, is written back untouched, and bitcoind refusing to start on it beats the package quietly deleting the restriction.

**Values are written verbatim.** bitcoind takes everything after the first `=` as the value, quotes and backslashes included, up to the end of the line or a `#`. The package quotes and escapes nothing, so a Block Notify command reaches the shell exactly as entered, and Block Notify and the peer lists refuse `#` and line breaks.

**An empty Connect list disables automatic outbound connections.** The file model reads `connect=` and `connect=0` as empty and saves the restriction as `noconnect=1`. Older revisions keep the flag on downgrade even though they do not show it in Peer Settings. An empty Add Node list does not restrict automatic connections. Saving an existing Connect configuration preserves hand-written `addnode=` entries.

In the default section, a negating `noconnect` discards earlier `connect` targets, not later ones. Core treats `noconnect=0` as a target, not a negation. The file model preserves that hidden target while the visible Connect list is unchanged.

Modeled booleans, numbers and `blockfilterindex` in this file’s default section use Core’s first effective value after the last negation. Form limits on numbers apply to edits, not file reads. A final numeric negation prefills as unset, except `noprune`, which prefills as `0`. An unrelated save keeps a final negation so a later `includeconf` value can still apply. Entering a different number replaces the negation; saving `0` over `noprune` does not turn off pruning configured in an included file. Pruning writes an explicit `txindex=0` instead. A suffixed `maxuploadtarget` stays in the file until Other Settings supplies a value in MiB.

An unrelated save preserves the block filter index’s all-types or named-filter mode. It leaves `blockfilterindex` and `disablewallet` unset when absent from the main file, so an included assignment can still apply.

### store.json

StartOS-side state, none of it upstream configuration. `reindexBlockchain` and `reindexChainstate` are one-shot flags: the next start converts each into a bitcoind argument and clears it. `fullySynced` gates the Sync Complete notification, and `snapshotInUse` and `enableIpc` record choices the actions made. `reattachPeerOnions` keeps the legacy peer-address migration pending until a compatible Tor and an enabled peer binding are available. `i2pAddress` is the I2P address bitcoind reported at the last I2P check, or null when it served none; init passes it to I2Pd. `standaloneI2pConfigured` records whether this data directory has adopted the separate I2Pd service, so a later init does not offer the conversion again just because I2Pd was removed.

The store is shared across bitcoind flavors. Its loose schema preserves keys even on flavors that do not use them.

## Dependencies

Two, both optional and conditional on how the node is configured.

| Dependency | Kind      | Health checks | Mounts | Why                                                                   |
| ---------- | --------- | ------------- | ------ | --------------------------------------------------------------------- |
| Tor        | `running` | none          | none   | Outbound connections to onion peers, and advertising an onion address |
| I2Pd | `running` | none | none | Inbound and outbound connections to I2P peers |

Tor becomes a running dependency only when the node is actually set up for onion connectivity — an `externalip` containing a `.onion`, or an `onlynet` that includes `onion`. The optional dependency is declared once in `startos/dependencies.ts`; its `enabled` watcher activates that running requirement only in those cases.

Tor's SOCKS address is resolved over the service bridge with a fallback port, so `-onion` is passed on **every** start whether or not Tor is installed. A missing Tor is a connection refused, not an error, and the fallback keeps the address stable across Tor being installed, updated, or removed, so those events do not restart Bitcoin.

The StartOS Tor service manages inbound onion addresses for the **Peer** interface. The package passes `-listenonion=0` to turn off Bitcoin Core's automatic onion service creation. Core still advertises the StartOS onion address via `externalip` and uses the SOCKS proxy for outbound onion peers.

**Onion peers have a listener of their own.** An init step asks Tor, through `tor-startos`'s `setupOnionTarget`, to forward the Peer interface's onion addresses to container port 58335 instead of 58333, and repeats the request whenever Tor is installed or updated. The package clears the target on uninstall and on a rollback, and Tor uses it only while it is bound, so a version or flavor without the relay gets the old forward back. The `onion-relay` daemon, `socat` in the bitcoind image run under `tini -g` so its per-connection children stop with it, passes each connection on to bitcoind's `127.0.0.1:58336=onion` listener. Core therefore knows those peers arrived over Tor: it advertises only its onion address to them, never the public IPv4 in `externalip`, and gives them the eviction protection it reserves for onion peers. Because they reach bitcoind from loopback, a misbehaving one is disconnected without its address being discouraged, which would otherwise refuse every onion peer at once. The 58335 binding exports no interface, so it stays on loopback and the LXC bridge. A Tor older than `0.4.9.17:4` has no Set Onion Target and forwards to 58333, where onion peers are indistinguishable from clearnet ones; the dependency version range asks for the newer one.

**I2Pd is a running dependency while I2P is on** and `onlynet` is empty or includes `i2p`. Bitcoin uses I2Pd's resolved SAM binding for peering and gives `btc-rpc-proxy` the resolved SOCKS binding for fetching pruned blocks from I2P peers. Without a SAM binding, Bitcoin points SAM at its own loopback and keeps the `onlynet` restriction on automatic outbound connections. Bitcoin reconfigures when a binding appears, disappears, or changes port. With I2P on but excluded by `onlynet`, SAM stays on that loopback address and inbound I2P is off. The same holds with I2P off if `bitcoin.conf` has a network section or an `includeconf`, because Core exits when one of those selects `i2p` and it has no SAM address. On the loopback address inbound I2P is always off; connected to I2Pd, Core applies `i2pacceptincoming` from wherever it is set.

**bitcoind accepts I2P peers itself, over SAM, not through an I2Pd tunnel.** Core therefore sees each peer's own I2P address, which a tunnel would replace with one shared bridge address. The key is `i2p_private_key` in the `main` volume, so the address belongs to this package and survives I2Pd being reinstalled. An init step tells I2Pd, through `i2pd-startos`'s `setupOwnI2pAddress`, that this package manages I2P on the Peer interface: I2Pd lists the address there with no delete button and refuses to add a tunnel.

## Network Access and Interfaces

Two interfaces. Three more hosts bind ports with no interface attached: `rpc-local`, `peer-local`, and, when ZeroMQ is enabled, `zmq`.

| Interface          | Id            | Type | Port                   | Present                                         |
| ------------------ | ------------- | ---- | ---------------------- | ----------------------------------------------- |
| RPC                | `rpc`         | api  | 8332                   | always                                          |
| Peer               | `peer`        | p2p  | 8333 (container 58333) | always                                          |

**Legacy peer onions:** every init retires the old container-port 8333 binding on `peer` if it is still there, then asks Tor, through `tor-startos`'s `setupOnionReattachment`, to attach that host's retained addresses to container port 58333. It is an init step rather than a migration because an install whose data version is a range, which a Knots switch leaves behind, never runs a migration's `up()`. Their public onion port remains 8333. The request waits for Tor `0.4.9.13:1` or later and for the peer binding to be enabled. It never automatically moves an address from another host.

**`zmq` is bridge-only.** When ZeroMQ is enabled, bitcoind publishes `rawblock` and `hashblock` on container port 28332 and `rawtx`, `hashtx`, and `sequence` on 28333. ZeroMQ has no authentication, and those topics include the node's own transactions as it broadcasts them, so the `zmq` host binds both ports with no exported interface, which keeps them on loopback and the LXC bridge — never the LAN, never the internet. A dependent resolves each port on its own with `sdk.host.getBridgeAddress({ hostId: zmqHostId, internalPort: zmqPortBlock })` (or `zmqPortTransaction`); no `ssl` option, as for `peer-local`. An app running off the server cannot subscribe.

**Port 8332 belongs to `btc-rpc-proxy`, not bitcoind.** bitcoind binds `0.0.0.0:58332` with REST enabled; the proxy takes 8332, forwards JSON-RPC to it, and answers everything else — REST included — 404. On a pruned node it additionally fetches blocks the node has pruned from the p2p network on demand and verifies them against their hash, merkle root, and witness commitment, and that no transaction repeats, before answering. The interface, port, and credentials are identical pruned or not.

**`rpc-local` is bitcoind's own port, bridge-only.** Bitcoin Core's REST interface is unauthenticated and cannot be enabled per binding, so it must never sit on the exported `rpc` host, which the user may publish on the LAN, Tor, or a clearnet domain. The `rpc-local` host publishes 58332 with no exported interface, which keeps it on loopback and the LXC bridge, and a dependent that reads over REST (electrs) resolves it with `sdk.host.getBridgeAddress({ hostId: rpcLocalHostId, internalPort: rpcPortLocal })` — no `ssl` option, as for `peer-local`. It bypasses the proxy, so a pruned node's missing blocks are not fetched there.

**`peer-local` is a binding, not an interface, and dependents have to know the difference.** bitcoind plain-`bind`s container port 58333, `whitebind`s 58334, and binds `127.0.0.1:58336=onion` behind the onion relay on 58335. The `peer` interface maps onto the first; the `peer-local` host publishes the second with no exported interface, which keeps it on loopback and the LXC bridge — never the LAN, never the internet. A dependent that pulls historical blocks over p2p (electrs, NBXplorer) resolves it with `sdk.host.getBridgeAddress({ hostId: peerLocalHostId, internalPort: peerPortLocal })` and connects with `noban`, `download`, and `mempool` permissions, exempt from inbound eviction and from the upload-target cutoff. Both exemptions presuppose an inbound slot to take. bitcoind reserves 11 connections for its own outbound peers. Core protects up to 28 candidates during normal inbound eviction, and 20 during transaction-relay quota eviction. The default 50% relay quota counts whitelisted peers too; when no candidate can be evicted, Core disconnects even a whitelisted arrival. The config field floors at 53, leaving 42 inbound slots and a 21-peer transaction-relay quota, enough to evict a public peer for a peer-local dependent. Pointed at `peer` instead, it lands on the plain bind with no permissions, in the same pool as anonymous inbound peers.

## Installation and First-Run Flow

There is no setup wizard, no credential to enter, and no task raised at install — the node begins its Initial Block Download as soon as it is started. What install does do is size two settings to the hardware it landed on.

1. **Disk-aware sizing.** On a disk below roughly 900 GB, `prune` is seeded to the 550 MiB floor, and the Pruning field is required there with that floor as its minimum, so neither Other Settings nor a dependent's Auto-Configure can make the node archival, and the Transaction Index field is disabled in the form; above it, the node starts archival. These are restrictions on the configuration forms, not on the file model: a hand-set `prune=0` survives init, and an existing archival configuration stays archival until it is saved through a form that includes Pruning. Pruning also forces `txindex` off whenever it is on.
2. **Seeded divergences.** The ZeroMQ publishers and `blockfilterindex` are switched on because dependent services need them, `dbcache` and `dbbatchsize` are scaled to system RAM for the duration of the sync, and `assumevalid` is pinned.
3. **Every init repairs both models.** Install, update, and restore each merge `store.json` and `bitcoin.conf`, which fills in missing keys and corrects invalid ones. An update is therefore how a new enforced value reaches an existing install.
4. **`externalip` is derived, not asked for.** It follows whatever addresses are published on the peer interface, so adding a Tor address there is what makes the node advertise it and what turns Tor into a running dependency.
5. **Every start** runs `nocow` and `clean-chainstate-old` before bitcoind.
6. **When sync completes**, and on a snapshot-bootstrapped node once background validation has too, `synced-true` posts a Sync Complete notification and clears the two cache settings. It fires once per data directory; a reindex resets the flag, so it fires again when that finishes.
7. **I2P settings carry over from releases and flavors with a bundled router.** A node whose `onlynet` excludes I2P is left alone. Otherwise, on first conversion, I2P stays on if I2Pd is installed or if a setting may rely on it: `i2p` in `onlynet`, a `connect`, `addnode` or `seednode` peer at an I2P address, Private Broadcast, or any network section or `includeconf`, whose contents the package does not interpret. Otherwise it is switched off and an optional [task](#tasks) offers to turn it back on.

## Actions

Seventeen actions, fifteen of them user-facing. The OS already carries each one's name, description, warning, visibility, permitted statuses, and input schema; what follows is what it cannot. One thing applies to all of them that write `bitcoin.conf`: `main` watches the whole file, so a write that changes any value restarts Bitcoin Core, while a form submitted unchanged is not written and does not restart.

### Mempool, Peer, RPC, and Other Settings

The four configuration actions. Each writes only the fields it presents, and each costs seconds plus a restart. All are safe to re-run; the form is pre-filled from the current file, so re-running without editing is a no-op.

- **Other Settings** carries the two consequential ones. Turning pruning **off** sets the reindex flag, so the next start rebuilds the databases from the blocks already on disk. Turning it **on** forces `txindex` off and has the proxy fetch pruned blocks.
- **Peer Settings** refuses, rather than writes, the combinations bitcoind will not start with: Private Broadcast together with `connect` peers, Private Broadcast with an `onlynet` that excludes both `onion` and `i2p`, and switching I2P off while `i2p` is the only network in `onlynet` — the one case where dropping `i2p` would widen the node rather than narrow it. Switching I2P off otherwise drops `i2p` from Onlynet if it was selected.
- **Mempool Settings** and **RPC Settings** are plain field edits with no side effects beyond the restart.

### Generate RPC User Credentials, Delete RPC Users

Run **Generate RPC User Credentials** to give an external wallet or app its own login; dependent StartOS services do not need it. It appends an `rpcauth` entry to `bitcoin.conf` and returns the generated password once, masked and copyable — only a hash is stored, so a lost password cannot be recovered. Re-running with a username that already exists returns an error rather than replacing it, so it is safe to retry.

**Delete RPC Users** removes selected entries and is disabled when there are none. Deleting a user immediately breaks anything still authenticating as it.

### Reindex Blockchain, Reindex Chainstate

Both set a flag in `store.json` and then restart the node if it is running, or take effect at the next start if it is not; the reindex itself happens inside bitcoind. Both also clear `fullySynced`, so the Sync Complete notification fires again at the end.

**Reindex Blockchain** rebuilds the block and chainstate databases from genesis. On an archival node it re-uses the blocks on disk; on a pruned node it is equivalent to syncing from scratch, which can take weeks on modest hardware. **Reindex Chainstate** rebuilds only the chainstate and is strictly faster, and is hidden on pruned nodes, where it does not apply. Reach for either only for suspected corruption — they are safe to repeat, but each costs a full rebuild.

### Delete Peer List, Delete Transaction Index, Delete Coinstats Index, Delete Block Filter Index

Four recovery actions for a corrupted file, each requiring the service to be stopped because bitcoind holds these open while running. Each deletes one thing and nothing else; the node recreates it on the next start — an index only if it is still enabled.

| Action                    | Removes                  | Cost of the rebuild                          |
| ------------------------- | ------------------------ | -------------------------------------------- |
| Delete Peer List          | `peers.dat`              | None — peers are rediscovered                |
| Delete Transaction Index  | `indexes/txindex`        | A full re-index over the chain on next start |
| Delete Coinstats Index    | `indexes/coinstatsindex` | A full re-index over the chain on next start |
| Delete Block Filter Index | `indexes/blockfilter`    | A full re-index over the chain on next start |

An index rebuild reads every block, so on a node that has already pruned them it needs Reindex Blockchain instead.

All four are idempotent: deleting a file that is already gone succeeds.

### Download UTXO Snapshot (assumeutxo)

Bootstraps a new node from a UTXO snapshot instead of waiting out a full sync. Run it on a node that is still syncing; it is hidden once the node is fully synced, and disabled while a download is running or a loaded snapshot is still being validated.

- **What it changes:** downloads the snapshot into `tmp/snap/` on the `main` volume — over https only, redirects included, and only once 11 GiB is free there — loads it with `loadtxoutset` as the active chainstate, and sets `snapshotInUse` in `store.json`.
- **Cost:** hours. The download is bounded by a transfer-speed floor rather than a deadline, and by size: it stops at 11 GiB, above the largest snapshot this Core accepts (height 880,000's, 10.45 GB), counted across all six attempts a dropped transfer may resume in. It then waits — up to six hours — for the node's headers to reach the snapshot height before loading. Background sync from genesis continues underneath and eventually validates up to that height; the `background-validation` health check tracks it.
- **What happens next:** the action returns as soon as the download starts, so the work outlives the request. Success is visible as the chainstate jumping forward; failure arrives as a [task](#tasks).
- **Repeat safety:** safe to re-run, but not resumable across attempts. The temporary file is deleted whether the attempt succeeded or failed — `loadtxoutset` consumes it — so a retry downloads from scratch.
- **Trust:** the snapshot is checked against a hash compiled into bitcoind, but the URL is fetched before that check, so only use a source you trust. Its certificate must chain to a public CA, so a server on the LAN with a self-signed certificate is refused.

### Enable IPC

Toggles Bitcoin Core's experimental multiprocess IPC socket, which changes which binary the daemon runs — `bitcoin-node` instead of `bitcoind`, with `-ipcbind` — so it restarts the service when the value actually changes. Leave it off unless an integration calls for it. The socket path appears in Runtime Information once enabled.

### Runtime Information

A read-only snapshot for diagnosis: peer counts split inbound and outbound, block height against synced height, sync percentage, soft-fork and BIP9 signalling state, and the IPC socket path when IPC is on. Requires the service to be running, changes nothing, and is free to repeat.

### Hidden: Auto-Configure, Create RPC Credentials

Both are `visibility: 'hidden'` — not user-facing, and never something to tell a user to run. **Auto-Configure** is how a dependent service requests configuration; the surface it can reach is deliberately narrow (block filters, `blocknotify`, `blockreservedweight`, coinstats index, bloom filters, pruning, `txindex`, enabling the wallet, ZeroMQ), and `raw` — with `rpcauth`, `whitelist`, `externalip`, and the peer lists — is unreachable from it. **Create RPC Credentials** lets a dependent register an `rpcauth` user with a password it already holds, subject to a minimum length the user cannot override.

## Tasks

Tasks report failures the user has to act on, and one offers a choice.

| Task                   | Severity    | Raised when                                                                                       | Cleared when                             |
| ---------------------- | ----------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Download UTXO Snapshot | `important` | A snapshot download or load fails; the error is the task's reason                                 | The action is run again                  |
| Reindex Blockchain     | `critical`  | A corrupt or unreadable block, a corrupt block database, or a chainstate failure on a pruned node | The action is run                        |
| Reindex Chainstate     | `critical`  | An unsupported chainstate format or failed replay on an unpruned node                             | The action is run, or pruning is enabled |
| Peer Settings | `optional` | A node that used the bundled I2P router is converted with I2P off. The task opens only the I2P setting. | The action succeeds, or the task is dismissed |

The snapshot task is `important`: a node without a snapshot syncs normally, so nothing should be blocked. It can return — a second failed attempt raises it again with the new error.

The reindex tasks are `critical`: they block startup until the action is run. The watcher matches the specific Core diagnostics listed in `startos/fatalErrorMessages.json`. Generic advice to reindex can accompany a clock error and does not raise a task. Reindex Blockchain re-checks stored blocks, drops corrupt ones, and downloads replacements from peers. Reindex Chainstate reuses stored blocks and cannot repair a corrupt block. On a pruned node, chainstate failures prompt Reindex Blockchain instead, and enabling pruning clears a pending Reindex Chainstate task; the next start raises Reindex Blockchain if the error remains. If a Reindex Chainstate task survives enabling pruning, its action points the user to Reindex Blockchain instead of queuing a rebuild. Running Reindex Blockchain also clears a pending Reindex Chainstate task, and a queued full reindex replaces a queued chainstate rebuild. A chainstate rebuild still queued when pruning is enabled is dropped at the next start; if Core rejects one anyway (pruning set through an `includeconf` file), the task asks for Reindex Blockchain. A reindex action restarts Bitcoin only when it is running; one held stopped by a task starts on its own once the task clears.

## Health Checks

Nine checks at most, and three of them can never report a failure: they describe the node's reachability posture rather than its health.

| Check                   | Displayed             | Probes                                                                                                         | Grace       | Present                                    |
| ----------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------ |
| `bitcoind`              | RPC                   | Waits for `.cookie` to appear, then that the RPC port is listening                                             | SDK default | always                                     |
| `sync-progress`         | Blockchain Sync       | `getblockchaininfo` plus `getchaintips`, every 30 s (5 s while starting or failing)                            | —           | always                                     |
| `background-validation` | Background Validation | `getchainstates`, plus `getblockheader` for the snapshot's base while one is unvalidated, on the same schedule | —           | always                                     |
| `index-sync`            | Index Sync            | `getindexinfo`, plus `getblockchaininfo` only while an index is behind, on the same schedule                   | —           | always                                     |
| `peers`                 | Peers                 | `getnetworkinfo`, on the same schedule                                                                         | 5 minutes   | always                                     |
| `i2p` | I2P | I2Pd's installed and running state, then `getnetworkinfo` for the node's I2P address or `getpeerinfo` for an outbound I2P peer | — | always |
| `tor`                   | Tor                   | Tor's installed and running state, and whether an onion address is published                                   | —           | always                                     |
| `clearnet`              | Clearnet              | Whether a non-onion address is published                                                                       | —           | always                                     |
| `proxy`                 | RPC Proxy             | That the proxy's port is listening                                                                             | —           | always                                     |

**`bitcoind` failing** means the RPC port never opened. The cookie is deleted at the start of every run and recreated by bitcoind itself, so a check still waiting on it is one where bitcoind is not reaching the point of serving RPC — read the service logs for a startup or database error rather than looking for a networking fault.

**`sync-progress` is a progress meter, not a fault indicator.** It reports a percentage for the whole of the Initial Block Download, which legitimately runs for hours to days. It succeeds once bitcoind clears `initialblockdownload` with its best header at most one block above its tip, and also while that flag is still set if `getchaintips` reports no non-invalid tip above the active one — the flag lags a node that has in fact caught up, and a node with nothing above its tip has nothing left to fetch. The flag stays cleared for as long as bitcoind runs, so a node that falls behind later, after an outage or a stalled download, reports `loading` with the number of blocks it has yet to connect. One header ahead is a new block between arriving and connecting, and still counts as synced. It reports `starting` whenever the RPC call fails, which is normal while the node is coming up; when the failure is RPC warmup (`-28`) the message carries bitcoind's own account of what it is doing, so a long `Verifying blocks…` or the `Replaying blocks…` that follows an unclean stop is visible rather than indistinguishable from a hang. Before the first block connects it reports the height of the header chain rather than a block percentage that would sit at 0.00% for the whole of that phase. The two chain checks share one probe for their RPC calls, so both separate a node that is not answering yet — `starting` — from a call that could not be run at all or a reply that could not be parsed, which is the only condition under which either reports `failure`.

**`background-validation` covers what `sync-progress` cannot see after a UTXO snapshot.** A loaded snapshot becomes the active chainstate, so `initialblockdownload` clears once it reaches the tip and `sync-progress` succeeds, while a second chainstate is still downloading and validating every block from genesis up to the snapshot's base. Until it finishes those blocks are not on disk, so anything that reads history — REST, `getblock`, a rescan — fails for them. The check reports `loading` with the background chainstate's height as a percentage of the snapshot base while `getchainstates` lists an unvalidated snapshot chainstate, and success otherwise, which is every node that never loaded a snapshot. A dependent that reads the chain from genesis should require it alongside `sync-progress`; `synced-true` does.

**`index-sync` is separate from `sync-progress` because the indexes are.** `getindexinfo` lists only the indexes actually enabled, so the check reports `disabled` when there are none and success when every one of them sits at the tip — the normal state throughout IBD, where an index follows block connection rather than trailing it. It goes to `loading` when one falls behind, naming the furthest behind and its height as a percentage of the chain tip. The case it exists for is enabling an index on a node that is already synced: that starts a backfill from the first block, during which `getrawtransaction`, `getblockfilter`, and `gettxoutsetinfo` answer for only the part of the chain the index has reached, while `sync-progress` reports the node fully synced. An index that is behind is working, not broken, so that reads as `loading`; the only thing that reddens this check is bitcoind failing to answer or answering with something unreadable.

**`peers` reports the connection count** — outbound and inbound — and fails only when bitcoind has no outbound peer once the five-minute grace period is over. That is a node that cannot follow the chain on its own: usually every network it may use is unreachable, such as `onlynet` set to onion with Tor stopped. A node with outbound peers and no inbound ones is healthy, the same as for `tor` and `clearnet`. It reports `disabled` while peer-to-peer networking is switched off with `setnetworkactive false`.

**`i2p` succeeds once bitcoind lists its own I2P address**, which it does only while its session with I2Pd is up. With inbound I2P off there is no address, so an outbound I2P peer counts instead. After an I2Pd restart bitcoind reconnects on its own. It reports `disabled` when I2P is off, excluded by `onlynet`, I2Pd is not installed or not running, or peer-to-peer networking is switched off. The state of the router itself is I2Pd's own health check.

**`tor` and `clearnet` cannot fail.** Each reports `disabled` when its transport is off or excluded by `onlynet`, and otherwise success, with the message distinguishing inbound-and-outbound (an address of that kind is published on the peer interface) from outbound-only. A node with no published address is healthy; it simply cannot receive connections.

## Backups and Restore

`main` is copied with an exclude list rooted at the volume; `public` is not backed up. There is no dump step and no database engine involved. The default mainnet wallet directory is `wallets/`, outside these exclusions. An explicitly configured wallet directory stays in place. The wallet migration refuses to move files if the new layout cannot preserve an autoload path. If an excluded directory contains a `wallet.dat` file, of any network, or a standalone legacy wallet database, the backup stops before rsync changes the target.

- **Excluded from `main`:** `blocks/`, `chainstate/`, `chainstate.old/`, `chainstate_snapshot/`, `indexes/`, `tmp/snap/` (Download UTXO Snapshot's scratch directory), and `.cookie` (regenerated every start). That is the entire chain, so a backup is megabytes rather than hundreds of gigabytes. Wallet journals are kept, so a wallet caught mid-write restores consistently.
- **Included:** `bitcoin.conf`, `store.json`, `wallets/`, `peers.dat`, and `i2p_private_key`, which holds the node's I2P address.
- **`i2pd` copies nothing**, but its directory stays in the backup with whatever an older release put there: an older package image cannot restore without it.

**A restore does not restore a synced node.** It restores the configuration, the wallets, and the package's own state; the node then performs a full Initial Block Download, rebuilding whichever indexes are enabled as it goes. Download UTXO Snapshot is the supported way to shorten that wait. Until the sync finishes, a restored wallet's balance is only as complete as the chain the node has actually verified.

## Limitations and Differences

1. **Blockchain data is never backed up.** A restore re-syncs the chain from the network.
2. **`rpcuser` and `rpcpassword` are not supported.** They are removed from `bitcoin.conf` on every write; authentication is the `.cookie` file or an `rpcauth` user created through the action.
3. **`mempoolfullrbf` and `consensusrules` cannot be set** — both are modelled as must-be-absent and are deleted like the credential pair above.
4. **Pruning is chosen by disk size**, not asked for, and pruning forces `txindex` off.
5. **`getblock` verbosity 2 still fails for a pruned block.** The proxy intercepts verbosity 0 and 1 only. Verbosity 2 could not be answered faithfully anyway: its per-input fee fields need undo data a pruned node no longer holds.
6. **CJDNS is unavailable.** StartOS provides no CJDNS transport, so it is not offered as an `onlynet` option — though one hand-written into `bitcoin.conf` is preserved rather than dropped. Clearnet, Tor, and I2P are all supported, Tor and I2P through their own services.
7. **The I2P router is a separate service.** Its settings, bandwidth and relaying are configured in I2Pd.
8. **IPC is experimental**, and toggling it restarts the service because it changes which binary runs.
9. **Shutdown is allowed five minutes** to flush the databases before SIGKILL.
10. **`-onion` is always passed**, so bitcoind counts Tor as reachable even when the Tor service is absent. With Private Broadcast enabled and neither Tor nor I2P actually working, `sendrawtransaction` submissions are retried in memory and never delivered.
11. **The repo maintains one branch per upstream major line**, each published as the same `bitcoind` package. Release notes and pinned upstream versions differ between them; the behavior documented here does not.

---

## Quick Reference for AI Consumers

```yaml
package_id: bitcoind
image: ./Dockerfile # upstream Guix release binaries on debian:stable-slim
architectures:
  - x86_64
  - aarch64
  - riscv64
subcontainers:
  - bitcoind-sub # the bitcoind daemon; the one to attach to
  - proxy-sub # btc-rpc-proxy; fronts 8332 on every node
volumes:
  main: /root/.bitcoin
  i2pd: null # unused; the bundled router's data, kept for rollback
  public: null # not mounted by bitcoind; dependents mount it read-only (rpcVolumeId)
file_models:
  - /root/.bitcoin/bitcoin.conf
  - /root/.bitcoin/store.json
startos_managed_env_vars:
  - MALLOC_ARENA_MAX # the node daemon only, on starts with fullySynced set
dependencies:
  - tor # optional; a running dependency only when onion connectivity is configured
  - i2pd # optional; a running dependency only while I2P is on and onlynet allows it
interfaces:
  rpc: { type: api, port: 8332 } # the proxy, JSON-RPC only; 58332 is bitcoind itself with REST, bridge-only, no interface
  peer: { type: p2p, port: 8333 } # container 58333; onions forward to 58335 (relayed to 127.0.0.1:58336=onion); 58334 is bridge-only, no interface
  # zmq: no interface; 28332 and 28333 bridge-only, bound only when ZeroMQ is enabled
actions:
  - mempool-config
  - peers-config
  - rpc-config
  - other-config
  - generate-rpcuser
  - delete-rpcauth
  - reindex-blockchain
  - reindex-chainstate # hidden while pruned
  - delete-peers
  - delete-txindex
  - delete-coinstats-index
  - delete-block-filter-index
  - assumeutxo # hidden once fully synced
  - ipc
  - runtime-info
  - autoconfig # hidden; driven by dependents
  - generate-rpc-dependent # hidden; driven by dependents
tasks:
  - { action: assumeutxo, severity: important }
  - { action: reindex-blockchain, severity: critical }
  - { action: reindex-chainstate, severity: critical }
  - { action: peers-config, severity: optional } # after converting a node that used the bundled I2P router
health_checks:
  - bitcoind # the daemon's ready check, displayed "RPC"
  - sync-progress # displayed "Blockchain Sync"
  - background-validation # displayed "Background Validation"
  - index-sync # displayed "Index Sync"
  - peers # displayed "Peers"
  - i2p # displayed "I2P"
  - tor
  - clearnet
  - proxy # displayed "RPC Proxy"
```
