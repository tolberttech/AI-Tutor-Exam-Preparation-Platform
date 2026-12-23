#!/usr/bin/env bash
# Usage: DATABASE_URL=... scripts/backup.sh /path/to/backup-folder
# Writes one compressed dump and checks that it can be read back. Restore steps are in docs/DEPLOYMENT.md.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL}"
folder="${1:?Give a folder for the backup}"
mkdir -p "$folder"
file="$folder/exampath-$(date -u +%Y%m%dT%H%M%SZ).dump"
umask 077
pg_dump --format=custom --no-owner --no-privileges --file="$file" "$DATABASE_URL"
pg_restore --list "$file" > /dev/null
echo "$file"
