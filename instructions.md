# Bitcoin Core

Bitcoin Core begins its Initial Block Download (IBD) — fetching and verifying the entire chain — the moment it launches; nothing needs configuring first. This page covers what's specific to running it on StartOS.

## Documentation

- [Start9 Bitcoin Guides](https://docs.start9.com/bitcoin-guides/) — running and syncing Bitcoin Core on StartOS, pruning, and connecting wallets and other services to it.
- [Configuration file](https://github.com/bitcoin/bitcoin/blob/31.x/doc/bitcoin-conf.md) — how `bitcoin.conf` is read and what its options mean.
- [Tor](https://github.com/bitcoin/bitcoin/blob/31.x/doc/tor.md) — how Bitcoin Core reaches and accepts peers over Tor.
- [I2P](https://github.com/bitcoin/bitcoin/blob/31.x/doc/i2p.md) — how Bitcoin Core reaches and accepts peers over I2P.
- [ZeroMQ](https://github.com/bitcoin/bitcoin/blob/31.x/doc/zmq.md) — the block and transaction notifications other services subscribe to.
- [Reducing traffic](https://github.com/bitcoin/bitcoin/blob/31.x/doc/reduce-traffic.md) — the upload limit, blocks-only mode and other ways to cut bandwidth.
- [Managing wallets](https://github.com/bitcoin/bitcoin/blob/31.x/doc/managing-wallets.md) — creating, backing up and restoring Bitcoin Core wallets.
- [assumeutxo](https://github.com/bitcoin/bitcoin/blob/31.x/doc/assumeutxo.md) — how a node syncs from a UTXO snapshot and validates the older blocks in the background.

## What you get on StartOS

- **A full Bitcoin node** — downloads, verifies, and relays the entire blockchain, then stays in sync.
- **A JSON-RPC interface on port 8332** that other StartOS services (Lightning nodes, Electrum servers, mempool explorers) and external apps connect to.
- **ZeroMQ block and transaction notifications** for other services on your server that subscribe to them. ZeroMQ is not exposed to your local network.
- **Privacy networking out of the box** — connections to onion peers go over Tor, and a bundled I2P daemon accepts inbound I2P connections, with no setup required.
- **Disk-aware sizing** — on disks under roughly 900 GB the node prunes automatically (and leaves `txindex` off) to fit; on larger disks it runs as a full archival node. Either way it still behaves like a full node to anything using its RPC — see **Pruned nodes** below. Initial sync also runs with a temporarily larger database cache that reverts to the upstream default once it completes.
- **Configuration through StartOS actions** instead of hand-editing `bitcoin.conf`.
- **Shared `bitcoind` package id with Bitcoin Knots** — you can switch flavors without re-syncing the chain.

## Getting set up

There is no setup wizard and nothing required to start using Bitcoin Core — it begins syncing on first launch.

1. **Start Bitcoin Core**, then open its **Dashboard** tab to watch sync progress. A full Initial Block Download takes anywhere from several hours to a few days depending on your hardware, disk, and network.
2. To use a service that depends on Bitcoin Core — a Lightning node, an Electrum server, a block explorer — just install it; it configures its connection to Bitcoin Core automatically. It will report that it's waiting for Bitcoin to sync until IBD finishes.
3. To connect an external wallet or app, follow instructions in the Start9 Bitcoin guides (linked above).

## Using Bitcoin Core

Bitcoin Core surfaces its interfaces — RPC, peer, and the I2P console when you've enabled it — on the **Dashboard** tab; everything else is driven by actions in the service's sidebar.

### RPC access

The JSON-RPC API listens on port 8332. Dependent StartOS services connect and configure themselves automatically when you install them — you set nothing up. For an external wallet or app, run **Generate RPC User Credentials** to mint a username and password, then point the app at port 8332. **Delete RPC Users** removes credentials you've created. `rpcuser`/`rpcpassword` lines in `bitcoin.conf` are not supported and are stripped; authentication is the `.cookie` file or `rpcauth` users.

### Pruned nodes

On a small disk Bitcoin Core runs **pruned** — it keeps validating every block but discards old block files once they're checked, so on-disk usage stays around a few hundred MB of recent blocks instead of the full multi-hundred-GB chain. Below roughly 900 GB of disk pruning is on by default, and **Other Settings** requires a target of at least 550 MiB, so it can't be turned off there. On a larger disk it is off by default; set how much to keep under **Other Settings**, where 0 means a full archival node.

So that a pruned node is still useful to wallets and services that occasionally need an old block, the bundled RPC proxy — `btc-rpc-proxy`, which fronts port 8332 on every node — steps in. When something requests a block the node has pruned, the proxy fetches that block from the peer-to-peer network on the spot and serves it back over the normal RPC. To anything that reads blocks over the RPC — a Lightning node rescanning, a wallet, BTCPay Server — the node looks like a full archival node and works with no special configuration. Electrum servers and block explorers read the chain other ways and still need an archival node; each asks you to turn pruning off when you install it, which the settings won't allow on a disk under roughly 900 GB. [Archival vs Pruned Nodes](https://docs.start9.com/bitcoin-guides/archival-vs-pruned.html) explains why. The only cost is a little latency whenever an old block is needed, since it comes over the network rather than off your disk.

### Configuration

Four actions write to `bitcoin.conf` for you. Only values that differ from upstream defaults are stored, and each field shows its upstream default.

- **Mempool Settings** — mempool size and expiry, persistence, bare-multisig and `OP_RETURN` relay policy, the minimum relay fee rate, sigop weighting, blocks-only mode.
- **Peer Settings** — which networks to use (`onlynet`: IPv4/IPv6/Tor/I2P), BIP324 v2 transport, private broadcast, the embedded I2P SAM proxy, and manual `addnode`/`connect` peers. **Connect** turns off automatic outbound connections even if its list is empty. Saving an existing Connect configuration keeps any `addnode` entries written by hand in `bitcoin.conf`. With an empty Connect list and no manual peers, the Peers check does not count zero outbound connections as a failure.
- **RPC Settings** — RPC server timeout, thread count, and work-queue depth.
- **Other Settings** — ZeroMQ, `txindex`, coinstats index, BIP158/BIP157 block filters, bloom filters, wallet options, pruning, database cache tuning, the block weight reserved for a mining service's coinbase, compact-block reconstruction memory, NAT-PMP/PCP port mapping, and a daily upload limit. If `bitcoin.conf` specifies an upload limit with a unit suffix, the field appears blank. Entering a number in MiB replaces it.

Turning on `txindex`, the coinstats index, or block filters after the chain is already synced starts a rebuild from the first block. The **Index Sync** health check on the Dashboard tracks it, and anything relying on that index — transaction lookups, filter-based wallet scans — stays incomplete until it finishes, even though the node itself reports fully synced.

Some options are fixed by the package and not exposed: RPC cookie authentication, the peer listen ports, `assumevalid`, and the Tor proxy. Advanced i2pd-daemon tuning isn't in the UI either — edit `i2pd.conf` on the `i2pd` volume if you need it.

To accept incoming Bitcoin connections over Tor, add a Tor address to the **Peer** interface. The StartOS Tor service manages that address.

### Outbound traffic

If you publish the **Peer** interface through StartTunnel to keep your home IP private, send Bitcoin Core's outbound traffic through that tunnel too. Connections Bitcoin Core opens itself to clearnet peers otherwise leave through your home router, so those peers see your home IP. While Bitcoin Core is limited to Tor and I2P, this doesn't apply. If you use the tunnel for another reason, such as a port your router can't forward, there is nothing to change.

### Maintenance

- **Reindex Blockchain** — rebuild blocks and chainstate from scratch (use after on-disk corruption).
- **Reindex Chainstate** — rebuild just the chainstate from existing blocks (hidden on pruned nodes).

If Bitcoin stops because its data is corrupt, StartOS shows a task to run the reindex that repairs it, and keeps the service stopped until you do. A corrupt block usually means failing hardware, most often memory, so it can come back until the faulty part is replaced.

- **Delete Peer List** / **Delete Transaction Index** / **Delete Coinstats Index** / **Delete Block Filter Index** — remove a corrupted peer list or index. The service must be stopped to run these; a deleted index is rebuilt on the next start if it is still enabled.

### Other actions

- **Download UTXO Snapshot (assumeutxo)** — fast-sync from a recent UTXO snapshot; available while running, hidden once fully synced. The URL must be a direct `https://` link to a `.dat` snapshot file, and the download needs 11 GiB of free disk space. Bitcoin reaches the tip quickly, then downloads and validates the older blocks in the background; the **Background Validation** health check tracks that, and services that read the whole chain, such as Electrum servers, can't index until it finishes.
- **Runtime Information** — connection count, block height, sync progress, soft-fork status, and (when enabled) the IPC socket path.
- **Enable IPC** — toggle Bitcoin Core's experimental multiprocess IPC socket. Toggling switches the running binary and the action restarts Bitcoin Core to apply the change; leave it off unless an integration you're using calls for it.

## Limitations

- **Blockchain data is not backed up.** Backups cover `bitcoin.conf`, `store.json`, wallets, and `peers.dat` — block and chainstate data re-sync after a restore. If a backup stops because a wallet is under an excluded folder, move the wallet to a backed-up folder on the Bitcoin volume before retrying.
- **Shutdown can take up to 5 minutes** while the database flushes; let it finish rather than force-stopping.
- **IPC is experimental** — toggling it restarts Bitcoin Core, and it's intended for advanced integrations.
- **Some i2pd tuning isn't in the UI** (log level, bandwidth class, transit limits, web console) — edit `i2pd.conf` directly if you need to change those.
- **The service log filters the I2P router's routine chatter.** Lines the router still prints carry an `[i2pd]` prefix; Bitcoin's own lines are unprefixed. Real router problems still appear — only known-routine network noise is dropped.
- **The bundled I2P router carries only your node's traffic.** It relays nothing for other I2P users, so enabling I2P costs you your own Bitcoin traffic and nothing more. An update also raised its bandwidth class from L to O, which makes inbound I2P reliable without adding any relayed traffic. Both are defaults: set `notransit` or the bandwidth class in `i2pd.conf` on the `i2pd` volume and your values stick — including turning relaying on, if you want to support the I2P network.
