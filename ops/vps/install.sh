#!/usr/bin/env bash
# TALEOFMUSIC jobs on the OVH VPS (instead of GitHub Actions schedules):
#   - maintenance: every hour at :17, 5 rounds of POST /api/maintenance (new sets, tracklists,
#     clean-ups) with 30 s pauses,
#   - watchdog: every 10 minutes checks /api/health; down twice → restarts the app on SEOHOST
#     (uploads tmp/restart.txt over FTPS).
# Run once as root:  sudo bash install.sh
# It asks for the two secrets (typed by the owner, never shown): MAINTENANCE_TOKEN (as set in
# the Node.js app on SEOHOST) and the FTP password of deploy@taleofmusic.com.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
apt-get update -qq && apt-get install -y -qq curl lftp > /dev/null

ENV=/etc/taleofmusic-ops.env
if [ ! -s "$ENV" ]; then
  read -rsp "MAINTENANCE_TOKEN: " TOKEN; echo
  read -rsp "FTP password for deploy@taleofmusic.com: " FTPPASS; echo
  umask 077
  esc() { local v=${1//\\/\\\\}; printf '%s' "${v//\"/\\\"}"; }  # for systemd's "…" quoting
  printf 'MAINTENANCE_TOKEN="%s"\nLFTP_PASSWORD="%s"\n' "$(esc "$TOKEN")" "$(esc "$FTPPASS")" > "$ENV"
  chmod 600 "$ENV"
fi

mkdir -p /opt/taleofmusic-ops
cat > /opt/taleofmusic-ops/maintenance.sh <<'SH'
#!/usr/bin/env bash
set -u
for i in 1 2 3 4 5; do
  out=$(curl -fsS --max-time 290 -X POST -H "Authorization: Bearer $MAINTENANCE_TOKEN" \
    https://taleofmusic.com/api/maintenance 2>&1) || echo "round $i failed"
  echo "round $i: ${out:0:400}"
  sleep 30
done
SH
cat > /opt/taleofmusic-ops/watchdog.sh <<'SH'
#!/usr/bin/env bash
set -u
SITE=https://taleofmusic.com
up() { curl -fsS -m 20 -o /dev/null "$SITE/api/health"; }
if up; then exit 0; fi
sleep 30
if up; then echo "slow once"; exit 0; fi
echo "Site not answering: restarting the app"
tmp=$(mktemp -d); date -u > "$tmp/restart.txt"
lftp -e "set ftp:ssl-force true; set ftp:ssl-protect-data true; set ssl:verify-certificate false; set net:timeout 30; open --env-password -u deploy@taleofmusic.com 188.210.222.6; put $tmp/restart.txt -o tmp/restart.txt; bye"
rm -rf "$tmp"
sleep 90
if up; then echo "Site was down and is back after a restart"; exit 0; fi
echo "Site is down and did not come back after a restart"; exit 1
SH
chmod 755 /opt/taleofmusic-ops/*.sh

unit() { # name, script, schedule, timeout
  cat > "/etc/systemd/system/taleofmusic-$1.service" <<U
[Unit]
Description=TALEOFMUSIC $1
After=network-online.target
[Service]
Type=oneshot
EnvironmentFile=$ENV
ExecStart=/opt/taleofmusic-ops/$2
TimeoutStartSec=$4
Nice=10
U
  cat > "/etc/systemd/system/taleofmusic-$1.timer" <<U
[Unit]
Description=TALEOFMUSIC $1 schedule
[Timer]
OnCalendar=$3
Persistent=true
RandomizedDelaySec=30
[Install]
WantedBy=timers.target
U
}
unit maintenance maintenance.sh "*-*-* *:17:00" 40min
unit watchdog watchdog.sh "*:0/10" 5min
systemctl daemon-reload
systemctl enable --now taleofmusic-maintenance.timer taleofmusic-watchdog.timer
systemctl start taleofmusic-watchdog.service || true
systemctl list-timers 'taleofmusic-*' --no-pager
echo "Done. Logs: journalctl -u taleofmusic-maintenance -u taleofmusic-watchdog -n 50"
