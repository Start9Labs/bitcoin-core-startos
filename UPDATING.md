# Updating the upstream version

The `bitcoind` image is built locally from `Dockerfile`: it downloads the upstream Guix-built release tarball from `bitcoincore.org`, verifies `SHA256SUMS.asc` against a pinned 5-of-7 quorum of Bitcoin Core release signers, and copies the binaries into a slim Debian runtime. This branch tracks **Bitcoin Core 30.x** releases only.

## Determining the upstream version

- **Bitcoin Core 30.x** — [bitcoin/bitcoin](https://github.com/bitcoin/bitcoin)
  - Latest 30.x release tag:
    ```sh
    gh release list -R bitcoin/bitcoin --limit 50 --json tagName -q '.[].tagName' | grep -E '^v30\.' | head -1
    ```
  - Current pin: `VERSION` build-arg under `images.bitcoind.source.dockerBuild.buildArgs` in `startos/manifest/index.ts`.

## The i2pd image

Pinned as `images.i2pd.source.dockerTag` in `startos/manifest/index.ts`: `purplei2p/i2pd:release-<version>` on Docker Hub. Releases are at <https://github.com/PurpleI2P/i2pd/releases>.

The service-log filter's drop list (`startos/i2pdLogFilter.ts`) uses exact message wording from the pinned i2pd images. Keep a rule and its fixture while any package sharing the filter pins a version that emits it. Bumping the `i2pd` image tag can reword those messages; that fails open — a reworded family passes the filter and the log flood returns — rather than dropping evidence, but it means an i2pd bump owes a re-validation: run `npm test`, then watch a few hours of live service logs and fold any reworded families back into the list (and its test corpus). The filter and its test ship verbatim in the Knots repos — update all three together.

## Applying the bump

1. Bump `VERSION` in `startos/manifest/index.ts` under `images.bitcoind.source.dockerBuild.buildArgs`.
2. The build fails with `MISSING FROM <binary>: <message>` when a binary lacks a diagnostic in `startos/fatalErrorMessages.json`. Check the corresponding error path in the release source. Update the diagnostic and its fixture in `test/fatalErrors.test.ts` if the wording changed; remove the entry if it no longer identifies a failure that warrants reindexing. The build checks for the string in the binary, not whether the daemon prints it to stderr.
3. If upstream rotated release signers, update `PINNED_FINGERPRINTS` in `Dockerfile` and refresh the keys in `assets/release-keys/`.
