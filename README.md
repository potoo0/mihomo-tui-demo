# mihomo-tui online demo

Static, browser-only demo for `mihomo-tui`. [unkernel](https://unkernel.dev/)
boots a disposable Alpine Linux guest in a WebAssembly kernel, downloads the
pinned `mihomo` release through a same-origin Cloudflare Worker route after the
guest is running, verifies it in the browser, and starts it through a PTY
rendered with xterm.js.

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

Open the URL printed by Vite. The first load fetches the pinned Alpine image;
after the guest boots, the Vite proxy fetches the pinned `mihomo` release and
the page verifies its SHA-256. Later loads reuse the browser HTTP cache.

Release binaries keep their upstream gzip compression and use a `.bin` suffix
on the web so static servers leave the already-compressed bytes untouched.

## Build

```sh
npm run build
```

The deployable static site is written to `dist/`. The `mihomo` release is not
part of that bundle: `/api/releases/mihomo/<version>` in `worker/index.js`
streams it from GitHub and keeps it in Cloudflare's Cache API.

## Pinned releases

Versions and SHA-256 digests live in `versions.json`. The page imports that file
to render its version labels and verify `mihomo` at runtime, while the Worker
uses it to pin the release URL. `scripts/fetch-assets.sh` uses the same file to
download and verify the Alpine and TUI artifacts bundled with the site. Neither
executable is compiled locally.

## Browser requirement

unkernel requires WebAssembly JSPI. Current Chrome/Edge releases are the most
reliable choice; recent Firefox and Safari releases are also supported where
JSPI is enabled. The page reports a clear error when the browser cannot boot the
kernel.
