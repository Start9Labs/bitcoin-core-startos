# Updating the upstream version

The `bitcoind` image is built from `Dockerfile`, which downloads the upstream release tarball from `bitcoincore.org` and verifies `SHA256SUMS.asc` against the release signers pinned in `PINNED_FINGERPRINTS`. This branch tracks **Bitcoin Core 32.x** releases only.

## Determining the upstream version

- **Bitcoin Core 32.x** — [bitcoin/bitcoin](https://github.com/bitcoin/bitcoin)
  - Latest 32.x release tag:
    ```sh
    gh release list -R bitcoin/bitcoin --limit 50 --json tagName -q '.[].tagName' | grep -E '^v32\.' | head -1
    ```
  - Current pin: `VERSION` build-arg under `images.bitcoind.source.dockerBuild.buildArgs` in `startos/manifest/index.ts`.

## The i2pd image

Pinned as `images.i2pd.source.dockerTag` in `startos/manifest/index.ts`: `purplei2p/i2pd:release-<version>` on Docker Hub. Releases are at <https://github.com/PurpleI2P/i2pd/releases>.

The service-log filter's drop list (`startos/i2pdLogFilter.ts`) matches the exact wording of known i2pd messages. The filter and its test corpus (`test/i2pdLogFilter.test.ts`) ship verbatim in `bitcoin-knots-sha256-startos`. Update both together and keep each message while either package still pins an image that emits it.

## Applying the bump

1. Bump `VERSION` in `startos/manifest/index.ts` under `images.bitcoind.source.dockerBuild.buildArgs`.
2. The build fails with `MISSING FROM <binary>: <message>` when a binary lacks a diagnostic in `startos/fatalErrorMessages.json`. Check the corresponding error path in the release source. Update the diagnostic and its fixture in `test/fatalErrors.test.ts` if the wording changed; remove the entry if it no longer identifies a failure that warrants reindexing. The build checks for the string in the binary, not whether the daemon prints it to stderr.
3. If upstream rotated release signers, update `PINNED_FINGERPRINTS` in `Dockerfile` and refresh the keys in `assets/release-keys/`.
