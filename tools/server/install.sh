#!/bin/sh
# Installerar den automatiska publiceringen på en Linuxserver med systemd. Kör med sudo i den här katalogen:
#   sudo sh install.sh
# Skapar systemanvändaren augat, katalogen /var/www/augat och timern som hämtar nya releaser.
# Webbserverns inställningar ändras inte: peka webbplatsens rot på /var/www/augat/current (se docs/drift.md).
set -eu
cd "$(dirname "$0")"

for cmd in curl unzip sha256sum flock systemctl; do
  command -v "$cmd" >/dev/null || { echo "$cmd saknas – installera det först (t.ex. apt install curl unzip)"; exit 1; }
done

id augat >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin augat
install -d -o augat -g augat -m 755 /var/www/augat /var/www/augat/releases
install -m 755 augat-update.sh /usr/local/bin/augat-update
install -m 644 augat-update.service augat-update.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now augat-update.timer

echo "Hämtar den senaste releasen nu …"
systemctl start augat-update.service
journalctl -u augat-update.service -n 5 --no-pager
ls -l /var/www/augat
