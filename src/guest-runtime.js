export const CONFIG_DIR = "/home/demo/.config/mihomo-tui";
export const RUNTIME_FILE = "config.runtime.yaml";

// Alpine's sudo shim delegates to doas. Keep root privileges in guest provisioning.
export async function createDemoUser(kernel) {
  const result = await kernel.exec("sh", ["-ec", String.raw`
    # MemoryFs assigns new files (including private runtime settings) to UID 1000.
    deluser user
    adduser -D -u 1000 demo
    addgroup sudo
    addgroup demo sudo
    echo 'demo:demo' | chpasswd
    echo 'permit :sudo' > /etc/doas.d/demo.conf
    chown demo:demo /home/demo/.config
    chmod 700 /home/demo
  `], { user: "root" });
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

export const GUEST_ENV = Object.freeze({
  HTTP_PROXY: "http://127.0.0.1:9",
  HTTPS_PROXY: "http://127.0.0.1:9",
  ALL_PROXY: "http://127.0.0.1:9",
  NO_PROXY: "127.0.0.1,localhost",
  http_proxy: "http://127.0.0.1:9",
  https_proxy: "http://127.0.0.1:9",
  all_proxy: "http://127.0.0.1:9",
  no_proxy: "127.0.0.1,localhost",
  COLORTERM: "truecolor",
});

export const SETUP_SCRIPT = String.raw`
set -eu
core="$HOME/.config/mihomo"

bin="$HOME/.local/bin"
data="$HOME/.local/share/mihomo-tui"
standard="$data/profiles/profile-standard"
advanced="$data/profiles/profile-advanced"
mkdir -p "$bin" "$standard" "$advanced" "$data/overrides" "$core/providers" "$core/rules"

echo "preparing aarch64 binaries"
gzip -dc /demo/mihomo.gz.bin > "$bin/mihomo"
rm -f /demo/mihomo.gz.bin
tar -xzf /demo/mihomo-tui.tar.gz.bin -C "$bin" mihomo-tui
chmod 755 "$bin/mihomo" "$bin/mihomo-tui"

cat > "$data/overrides/override-debug.yaml" <<'EOF'
name: Debug Mode
overrides:
  log-level: debug
  mode: rule
  unified-delay: true
  find-process-mode: off
EOF

cat > "$data/overrides/override-routing.yaml" <<'EOF'
name: Custom Routing
proxies:
  append:
    - name: Custom Direct
      type: direct
proxy-groups:
  prepend:
    - name: Custom Route
      type: select
      proxies: [Custom Direct, DIRECT, REJECT]
rules:
  prepend:
    - DST-PORT,19093,Custom Route
    - DOMAIN-SUFFIX,example.com,Custom Route
    - DOMAIN-SUFFIX,example.org,Custom Route
EOF

# Both profiles start from the same file so only the bindings change the result.
for profile in "$standard" "$advanced"; do
  cp /demo/demo/mihomo.yaml "$profile/source.yaml"
  cat > "$profile/metadata.yaml" <<'EOF'
source:
  type: file
  path: /demo/demo/mihomo.yaml
EOF
done
echo 'name: Demo Standard' >> "$standard/metadata.yaml"
cat >> "$advanced/metadata.yaml" <<'EOF'
name: Demo Advanced
overrides: [override-debug, override-routing]
EOF
cp "$standard/source.yaml" "$core/config.yaml"
cp /demo/demo/fixtures/proxy-provider.yaml "$core/providers/demo.yaml"
cp /demo/demo/fixtures/rule-provider.yaml "$core/rules/demo.yaml"

echo "starting mihomo core"
mihomo-tui core start

api_ready() (
  unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy
  wget -q -O /dev/null http://127.0.0.1:19093/version
)

ready=false
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  if api_ready; then
    ready=true
    break
  fi
  sleep 0.25
done

if [ "$ready" != true ]; then
  echo "mihomo did not become ready" >&2
  cat "$HOME/.local/share/mihomo-tui/direct/mihomo.log" >&2
  exit 1
fi

setsid sh -c 'while :; do env HTTP_PROXY=http://127.0.0.1:17892 HTTPS_PROXY=http://127.0.0.1:17892 ALL_PROXY=http://127.0.0.1:17892 http_proxy=http://127.0.0.1:17892 https_proxy=http://127.0.0.1:17892 all_proxy=http://127.0.0.1:17892 NO_PROXY= no_proxy= wget -q -O /dev/null http://127.0.0.1:19093/version || true; sleep 0.8; done' \
  >/dev/null 2>&1 &

# Seed the same record as a Standard apply. Keep mihomo.yaml in the TUI's
# serialized form so its candidate digest matches the running configuration.
digest=$(sha256sum "$core/config.yaml" | awk '{print $1}')
cat > "$data/applied.json" <<EOF
{
  "profile": "profile-standard",
  "name": "Demo Standard",
  "sha256": "$digest",
  "config_path": "$core/config.yaml",
  "reloaded": true,
  "applied_at": $(date +%s)
}
EOF

echo "demo-ready"
`;

export const TUI_COMMAND = String.raw`
mihomo-tui || exit $?
echo 'CLI: mihomo-tui core --help | mihomo-tui core status'
echo 'TUI: mihomo-tui'
echo 'sudo password: demo'
exec sh -i
`;
