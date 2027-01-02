#!/bin/sh
set -eu
# The runtime language takes precedence once saved by the TUI.
language=$1
cd "$2"
for file in "$3" config.yaml; do
  if [ -f "$file" ] && grep -q '^  language:' "$file"; then
    sed -i "s/^  language:.*/  language: $language/" "$file"
    exit 0
  fi
done
echo "Missing TUI language setting" >&2
exit 1
