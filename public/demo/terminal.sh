#!/bin/sh
mihomo-tui || exit $?
echo 'CLI: ↑ / ↓ browse commands, Enter to run'
echo 'TUI: mihomo-tui'
echo 'sudo password: demo'
export HISTFILE="$HOME/.ash_history"
exec sh -i
