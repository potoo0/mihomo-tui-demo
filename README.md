# mihomo-tui online demo

Static, browser-only demo for `mihomo-tui`. [unkernel](https://unkernel.dev/)
boots a disposable Alpine Linux guest in a WebAssembly kernel, starts a local
`mihomo` core in the guest, and connects the TUI to it through a PTY rendered
with xterm.js.

There is no demo backend and no real proxy configuration. The fixture server,
Mihomo API, and all traffic stay inside the browser tab's guest loopback.

The page UI defaults to Simplified Chinese. Use `Shift+L` in the running TUI to
choose Chinese or English; the page follows the TUI runtime configuration
without restarting the PTY.

## Run locally

```sh
npm install
npm run assets
npm run dev
```

Open the URL printed by Vite. The first load fetches the pinned Alpine image
and release binaries; later loads reuse the browser HTTP cache.

Release binaries keep their upstream gzip compression and use a `.bin` suffix
on the web so static servers leave the already-compressed bytes untouched.

## Build

```sh
npm run build
```

The deployable static site is written to `dist/`.

## Pinned releases

Versions and SHA-256 digests live in `versions.json`. The page imports that file
to render its version labels, and `scripts/fetch-assets.sh` uses the same values
to download and verify the GitHub release artifacts. Neither executable is
compiled locally.

## Browser requirement

unkernel requires WebAssembly JSPI. Current Chrome/Edge releases are the most
reliable choice; recent Firefox and Safari releases are also supported where
JSPI is enabled. The page reports a clear error when the browser cannot boot the
kernel.
