export const DEMO_DIR = "/tmp/mihomo-tui-demo";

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
demo=${DEMO_DIR}

rm -rf "$demo"
mkdir -p "$demo/core/providers" "$demo/core/rules"

echo "preparing aarch64 release binaries"
gzip -dc /demo/mihomo.gz.bin > "$demo/mihomo"
rm -f /demo/mihomo.gz.bin
tar -xzf /demo/mihomo-tui.tar.gz.bin -C "$demo" mihomo-tui
chmod 755 "$demo/mihomo" "$demo/mihomo-tui"

cp /demo/demo/mihomo.yaml "$demo/mihomo.yaml"
cp /demo/demo/fixtures/proxy-provider.yaml "$demo/core/providers/demo.yaml"
cp /demo/demo/fixtures/rule-provider.yaml "$demo/core/rules/demo.yaml"

echo "starting mihomo core"
setsid "$demo/mihomo" -d "$demo/core" -f "$demo/mihomo.yaml" >"$demo/mihomo.log" 2>&1 &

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
  cat "$demo/mihomo.log" >&2
  exit 1
fi

setsid sh -c 'while :; do env HTTP_PROXY=http://127.0.0.1:17892 HTTPS_PROXY=http://127.0.0.1:17892 ALL_PROXY=http://127.0.0.1:17892 http_proxy=http://127.0.0.1:17892 https_proxy=http://127.0.0.1:17892 all_proxy=http://127.0.0.1:17892 NO_PROXY= no_proxy= wget -q -O /dev/null http://127.0.0.1:19093/version || true; sleep 0.8; done' \
  >/dev/null 2>&1 &

echo "demo-ready"
`;

export const TUI_COMMAND = [
  `exec ${DEMO_DIR}/mihomo-tui`,
  "--config /demo/demo/tui.yaml",
].join(" ");
