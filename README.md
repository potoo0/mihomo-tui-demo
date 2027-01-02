# mihomo-tui online demo

Static, browser-only demo for `mihomo-tui`. [unkernel](https://unkernel.dev/)
boots a disposable Alpine Linux guest in a WebAssembly kernel, downloads the
pinned `mihomo` release through a same-origin Cloudflare Worker route after the
guest is running, verifies it in the browser, and starts it with `mihomo-tui core start`.
The TUI and shell share an xterm.js terminal.

There is no demo backend and no real proxy configuration. The demo uses local
provider files and sends sample traffic to the guest loopback API.

The page UI defaults to Simplified Chinese. Use `Shift+L` in the running TUI to
choose Chinese or English; the page follows the TUI runtime configuration
without restarting the PTY.

## Try Direct management

The demo opens on **Manage → Service** with **Demo Standard** already applied.
Use `x` to stop the Core, `s` to start it, and `r` to restart it. Press `?` for help.

Press Tab to open **Profiles**. Select **Demo Advanced** and press Enter to
preview it, then Enter again to apply it. Press `q` to close the preview.

- **Demo Standard** uses the local source without overrides.
- **Demo Advanced** uses the same source with **Debug Mode** and **Custom
  Routing**. Debug Mode enables debug logs and unified delay, sets rule mode
  and disables process lookup. Custom Routing adds the Custom Direct proxy
  and Custom Route group. Its first rule sends the sample traffic on port
  19093 through that group. Two more rules match example.com and example.org.

Look for **Custom Route** in Proxies and the three new entries in Rules.
Return to Manage → Profiles, select Demo Advanced and press `o` to edit its
bindings. Use Space to toggle Debug Mode, then Enter to save. Preview and
apply the profile again to change logging while keeping Custom Routing.

Apply Demo Standard to remove both overrides from the running configuration.
Refreshing the page resets the guest.

Press `q` from the main TUI to open the guest shell as `demo`. The TUI
and CLI both load `~/.config/mihomo-tui/config.yaml` by default. The
managed Core uses `~/.config/mihomo/config.yaml`.

```sh
mihomo-tui core status
mihomo-tui core restart
mihomo-tui core stop
mihomo-tui core start
mihomo-tui
```

For guest administration, run `sudo id` and enter `demo` at the password
prompt. Alpine provides `sudo` through its doas shim. Run the commands above
as `demo` so they share the same configuration and process record.

The guest has no systemd or external network configured. Service installation
and online Core downloads are outside this demo.

## Run locally

Use Node 24. The assets script downloads the published ARM64 musl TUI
archive and Alpine image and verifies their SHA-256 digests.

```sh
npm install
npm run assets
npm run dev
```

Open the URL printed by Vite. Both `npm run dev` and `npm run smoke` look for
`.cache/mihomo-linux-arm64-v1.19.32.gz` (version from `versions.json`).
Set `DEMO_MIHOMO_GZ` to override this path. If the file is missing, they
fetch the pinned release from GitHub. Both paths verify the gzip file's
SHA-256 before running it. The local cache stays out of Git and `dist/`.

Run `npm run smoke` in Node to check the initial profile, language switch,
TUI and CLI process controls, and override binding changes. The test queries
the running Core after profile changes and a restart.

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
verify Alpine and the TUI archive.

## Browser requirement

unkernel requires WebAssembly JSPI. Current Chrome/Edge releases are the most
reliable choice; recent Firefox and Safari releases are also supported where
JSPI is enabled. The page reports a clear error when the browser cannot boot the
kernel.
