#!/usr/bin/env bash
# Download pinned aarch64 release assets used by the static demo.
# This script never builds or patches any of the upstream projects.
set -euo pipefail

demo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
public_dir="$demo_dir/public"
versions_file="$demo_dir/versions.json"
tmp_dir=$(mktemp -d)
trap 'rm -rf -- "$tmp_dir"' EXIT

for program in curl awk; do
  command -v "$program" >/dev/null || { echo "Missing: $program" >&2; exit 1; }
done

json_value() {
  node -e '
    const fs = require("node:fs");
    const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const value = process.argv[2].split(".").reduce((current, key) => current?.[key], data);
    if (typeof value !== "string" || value.length === 0) process.exit(1);
    process.stdout.write(value);
  ' "$versions_file" "$1"
}

unkernel_version=$(json_value unkernel.version)
mihomo_version=$(json_value mihomo.version)
tui_version=$(json_value mihomoTui.version)
alpine_sha256=$(json_value unkernel.alpineSha256)
mihomo_sha256=$(json_value mihomo.sha256)
tui_sha256=$(json_value mihomoTui.sha256)

alpine_url="https://github.com/pithings/unkernel/releases/download/$unkernel_version/alpine.erofs"
firmware_url="https://github.com/pithings/unkernel/releases/download/$unkernel_version/THIRD-PARTY.md"
mihomo_url="https://github.com/MetaCubeX/mihomo/releases/download/$mihomo_version/mihomo-linux-arm64-$mihomo_version.gz"
tui_url="https://github.com/potoo0/mihomo-tui/releases/download/$tui_version/mihomo-tui-Linux-musl-arm64.tar.gz"

mkdir -p "$public_dir"

download() {
  local url=$1 destination=$2
  echo "Downloading ${url##*/}"
  curl --fail --location --retry 2 --silent --show-error "$url" --output "$destination"
}

verify() {
  local expected=$1 file=$2
  local actual
  actual=$(sha256sum "$file" | awk '{print $1}')
  if [[ $actual != "$expected" ]]; then
    echo "Checksum mismatch for $file: expected $expected, got $actual" >&2
    exit 1
  fi
}

download "$alpine_url" "$tmp_dir/alpine.erofs"
verify "$alpine_sha256" "$tmp_dir/alpine.erofs"

download "$mihomo_url" "$tmp_dir/mihomo.gz"
verify "$mihomo_sha256" "$tmp_dir/mihomo.gz"

download "$tui_url" "$tmp_dir/mihomo-tui.tar.gz"
verify "$tui_sha256" "$tmp_dir/mihomo-tui.tar.gz"

download "$firmware_url" "$public_dir/unkernel-THIRD-PARTY.md"

mv -- "$tmp_dir/alpine.erofs" "$public_dir/alpine.erofs"
mv -- "$tmp_dir/mihomo.gz" "$public_dir/mihomo.gz.bin"
mv -- "$tmp_dir/mihomo-tui.tar.gz" "$public_dir/mihomo-tui.tar.gz.bin"
