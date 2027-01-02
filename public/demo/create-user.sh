#!/bin/sh
# Runs as root only inside the Alpine guest.
set -eu
test -f /demo/demo/create-user.sh

# MemoryFs assigns new files (including private runtime settings) to UID 1000.
deluser user
adduser -D -u 1000 demo
addgroup sudo
addgroup demo sudo
echo 'demo:demo' | chpasswd
echo 'permit :sudo' > /etc/doas.d/demo.conf
chown demo:demo /home/demo/.config
chmod 700 /home/demo
