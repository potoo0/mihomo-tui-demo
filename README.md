# mihomo-tui online demo

The browser downloads the Alpine image, Mihomo Core and mihomo-tui in parallel
and verifies each SHA-256 digest. The status panel shows bytes received and,
when the response gives a reliable size, a percentage. The Core comes through
a same-origin Cloudflare Worker route.

[unkernel](https://unkernel.dev/) boots a disposable Alpine guest as soon as
the image and configuration files are ready. It reads the verified image
through a local blob URL. Once the guest and both binaries are ready, the demo
runs `mihomo-tui core start`. The TUI and shell share an xterm.js terminal.

There is no demo backend and no real proxy configuration. The demo uses local
provider files and sends sample traffic only to services inside the guest.

## Theme

Use the palette button in the toolbar to choose any built-in daisyUI theme.
The page defaults to Sunset and remembers your choice in this browser.
The terminal updates its background, text, cursor, selection and ANSI palette
in place, including the shortcut highlights. Switching themes preserves your session.

## Language

Open the demo with `?lang=en` or `?lang=zh-CN` to choose the initial language.
Without a URL override, the demo uses your last selection in this browser,
then the browser's preferred language (Chinese for `zh` locales, English otherwise).

Use **中 / EN** in the toolbar to switch languages. This reopens the TUI on
Manage and discards unsaved edits. The guest, running Core and saved profiles
stay intact. From the shell, the choice takes effect the next time you open
the TUI. To keep your current view, press `Shift+L` inside the TUI instead.
Both methods update the page and save your preference.

## Explore live traffic

Open **Overview (1)** for traffic totals, **Connections (2)** for active
transfers, or **Logs (5)** for routing decisions. The guest runs
`public/demo/traffic.sh` once per boot. BusyBox wget sends HTTP requests
through Mihomo on port 17892. The demo's `hosts` entries map all five names
to 127.0.0.1. A local HTTP responder on port 18080 generates the payloads.

| Host | Activity | Standard | Advanced |
| --- | --- | --- | --- |
| api.example.com | Core version request every 2 s | Demo Route | Custom Route |
| stream.example.com | 32 KiB/s for 16 s | Demo Route | Custom Route |
| download.example.com | 128 KiB/s for 8 s | Demo Backup | Custom Route |
| chat.example.org | 128 B/s for 25 s | Demo Route | Custom Route |
| ads.example.org | Request every 4 s | REJECT | REJECT |

Rates are targets. The clients discard the response bodies and reconnect
after a transfer ends, a connection is closed, or the Core restarts. New
connections use the selected route. To see a change immediately, close the
old connection with `t` in Connections and watch it reconnect.

## Try Direct management

The demo opens on **Manage → Service** with **Demo Standard** already applied.
Use `x` to stop the Core, `s` to start it, and `r` to restart it. Press `?` for help.

Press Tab to open **Profiles**. Select **Demo Advanced** and press Enter to
preview it, then Enter again to apply it. Press `q` to close the preview.

- **Demo Standard** uses the local source without overrides.
- **Demo Advanced** uses the same source with **Debug Mode** and **Custom
  Routing**. Debug Mode enables debug logs and unified delay, sets rule mode
  and disables process lookup. Custom Routing adds the Custom Direct proxy
  and Custom Route group. Its three rules match the Core API port 19093,
  the example.com suffix and chat.example.org. Ads remain blocked.

Look for **Custom Route** in Proxies and the three new entries in Rules.
Return to Manage → Profiles, select Demo Advanced and press `o` to edit its
bindings. Use Space to toggle Debug Mode, then Enter to save. Preview and
apply the profile again to change logging while keeping Custom Routing.

Apply Demo Standard to remove both overrides from the running configuration.
Refreshing the page resets the guest.

Press `q` from the main TUI to open the guest shell as `demo`. The TUI
and CLI both load `~/.config/mihomo-tui/config.yaml` by default. The
managed Core uses `~/.config/mihomo/config.yaml`.

Press ↑ once for `mihomo-tui core status` or twice for `mihomo-tui core --help`.
Use ↑ / ↓ to browse the sample commands and your own history. Press Enter to
run the selected command. Refreshing the page restores the sample history.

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

## Guest scripts

The browser and Node smoke test use the same file list in `src/guest-runtime.js`.
Edit the scripts in `public/demo/` and reload the demo to start a fresh guest.
These scripts run inside Alpine. Do not run them on the host.

- `create-user.sh` provisions the guest account as root.
- `setup.sh` installs the binaries and fixtures as `demo`, starts the Core and
  launches `traffic.sh` once.
- `language.sh` updates the language before the TUI starts or when it changes.
- `terminal.sh` opens the TUI and hands the terminal to an interactive shell on exit.

## Build

```sh
npm run build
```

The deployable static site is written to `dist/`. The `mihomo` release is not
part of that bundle: `/api/releases/mihomo/<version>` in `worker/index.js`
streams it from GitHub and keeps it in Cloudflare's Cache API.

## Pinned releases

Versions and SHA-256 digests live in `versions.json`. The page imports that file
to render its version labels and verify all three downloads, while the Worker
uses it to pin the release URL. `scripts/fetch-assets.sh` uses the same file to
verify Alpine and the TUI archive.

## Browser requirement

unkernel requires WebAssembly JSPI. Current Chrome/Edge releases are the most
reliable choice; recent Firefox and Safari releases are also supported where
JSPI is enabled. The page reports a clear error when the browser cannot boot the
kernel.
