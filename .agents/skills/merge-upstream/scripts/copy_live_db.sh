#!/bin/zsh
# Copies the live RainCode database into this checkout's .t3 for a throwaway `vp run dev`, and makes the
# copy inert. A server that starts on a plain copy believes it was restarted: it resumes every thread
# that was running, so a second real agent works in the user's project beside the first.
set -euo pipefail
WORK=${0:A:h:h:h:h:h}
DIR=$WORK/.t3/userdata; DB=$DIR/statev2.sqlite
[[ $DB != $HOME/.raincode/* && $DB != $HOME/.t3/* ]] || { echo "refusing: $DB is a live database"; exit 1 }
mkdir -p $DIR
rm -f $DB $DB-wal $DB-shm
sqlite3 -readonly ~/.raincode/userdata/statev2.sqlite ".backup '$DB'"
sqlite3 $DB "UPDATE scheduled_tasks SET enabled = 0;
  DELETE FROM orchestration_v2_effect_outbox WHERE status <> 'succeeded';"
python3 -I - $DIR/settings.json <<'P'
import json, os, sys
path = sys.argv[1]
settings = json.load(open(path)) if os.path.exists(path) else {}
settings["continueThreadsAfterServerUpdate"] = False
settings.pop("projectSettingsOverrides", None)
json.dump(settings, open(path, "w"), indent=2)
P
echo "inert copy at $DB, migration $(sqlite3 -readonly $DB 'SELECT max(migration_id) FROM effect_sql_migrations')"
