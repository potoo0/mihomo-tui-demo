#!/bin/sh
# BusyBox ash supports read -t for request timeouts.
# shellcheck disable=SC3045
# BusyBox nc starts a fresh copy of this handler for each loopback request.
# Only serve fixed responses. Request data never becomes a command or file path.
respond() {
  read -r -t 5 _method path _protocol || exit 1
  cr=$(printf '\r')
  while IFS= read -r -t 5 header; do
    [ "$header" = "$cr" ] || [ -z "$header" ] || continue
    break
  done
  case "$path" in
    /stream)   bytes=32768; ticks=16 ;;
    /download) bytes=131072; ticks=8 ;;
    /chat)     bytes=128; ticks=25 ;;
    *)         bytes=64; ticks=1 ;;
  esac
  printf 'HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nConnection: close\r\n\r\n'
  while [ "$ticks" -gt 0 ]; do
    printf '%*s' "$bytes" '' || break
    ticks=$((ticks - 1))
    sleep 1
  done
}

# Reconnect after a completed transfer, a manual disconnect or a Core restart.
request() {
  while :; do
    wget -Y on -T 10 -q -O /dev/null "$1"
    sleep "$2"
  done
}

if [ "$1" = respond ]; then
  respond
  exit
fi

nc -lk -s 127.0.0.1 -p 18080 -e sh "$0" respond &
export http_proxy=http://127.0.0.1:17892 HTTP_PROXY=http://127.0.0.1:17892
export no_proxy="" NO_PROXY=""
request http://api.example.com:19093/version 2 &
request http://stream.example.com:18080/stream 1 &
request http://download.example.com:18080/download 2 &
request http://chat.example.org:18080/chat 1 &
request http://ads.example.org:18080/ad 4 &
wait
