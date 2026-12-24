#!/bin/zsh
# Replace /Applications/RainCode.app with a new build once no thread is running.
# usage: swap_mac_app.sh NEW_APP [MAX_WAIT_MINUTES]   Run it in the background: it can wait for hours.
set -eu
new=$1 max=${2:-720}
db=~/.raincode/userdata/statev2.sqlite backups=~/.raincode/backups app=/Applications/RainCode.app
open_runs() { sqlite3 -readonly $db "select count(*) from orchestration_v2_projection_runs where completed_at is null" }
port_owner() { lsof -nP -iTCP:3773 -sTCP:LISTEN -t 2>/dev/null | head -1 || true }

codesign --verify --deep --strict $new
[[ $(/usr/libexec/PlistBuddy -c "Print CFBundleIdentifier" $new/Contents/Info.plist) == com.lankou.raincode ]]

# Three idle checks in a row, so a follow-up turn is not cut off between runs.
quiet=0
for ((i = 0; i < max; i++)); do
  if [[ $(open_runs || echo 1) == 0 ]]; then ((quiet += 1)); else quiet=0; fi
  ((quiet >= 3)) && break
  sleep 60
done
((quiet >= 3)) || { echo "TIMEOUT: a thread is still running; nothing was changed"; exit 1 }

saved=$backups/before-swap-$(date +%Y%m%d-%H%M); mkdir -p $saved
sqlite3 -readonly $db ".backup '$saved/statev2.sqlite'"
[[ $(open_runs) == 0 ]] || { echo "a thread just started; nothing was changed"; exit 1 }

osascript -e 'tell application id "com.lankou.raincode" to quit' || true
for i in {1..30}; do [[ -z $(port_owner) ]] && break; sleep 2; done
[[ -z $(port_owner) ]] || { echo "RainCode did not quit; nothing was replaced"; exit 1 }

rm -rf $backups/RainCode-previous.app
mv $app $backups/RainCode-previous.app
ditto $new $app
# macOS can drop an open right after the old app quits, so try again while no app is running.
# The server also answers before it is ready; only a ready one reports its database version.
for i in {1..40}; do
  pgrep -f "^$app/Contents/MacOS/RainCode\$" >/dev/null || open $app || true
  sleep 3
  env=$(curl -s -m 5 http://127.0.0.1:3773/.well-known/t3/environment || true)
  [[ $env == *databaseMigration* ]] && break
done
[[ $env == *databaseMigration* ]] || { echo "the new app is not answering; previous app: $backups/RainCode-previous.app, database: $saved"; exit 1 }
echo "SWAPPED at $(date '+%H:%M'); $(grep -o '"databaseMigration":[0-9]*' <<<$env); backup $saved"
[[ $(curl -s http://127.0.0.1:3773/apple-touch-icon.png | shasum) == $(shasum < ${0:A:h}/../../../../apps/web/public/apple-touch-icon.png) ]] && echo "boot icon is RainCode's" || echo "WARNING: boot icon is not RainCode's"
