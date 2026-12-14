#!/bin/sh
# Hämtar den senaste Augat-releasen från GitHub och publicerar den på servern.
# Körs av augat-update.timer (systemd). Kräver curl, unzip och sha256sum.
#
# Katalogerna under AUGAT_BASE:
#   releases/vX.Y.Z/   en uppackad version per release
#   current            länk till den version som visas; webbservern pekar hit
#
# Länken byts i ett enda steg, så besökarna ser aldrig en halvt uppackad webbplats.
# Gå tillbaka till en äldre version: ln -sfn releases/vX.Y.Z current.new && mv -T current.new current
set -eu

REPO="${AUGAT_REPO:-marwiss/Augat}"
BASE="${AUGAT_BASE:-/var/www/augat}"
KEEP="${AUGAT_KEEP:-3}"   # antal versioner som sparas (den aktuella tas aldrig bort)

log() { echo "augat-update: $*"; }

mkdir -p "$BASE/releases"
cd "$BASE"

# Bara en körning åt gången.
exec 9>"$BASE/.lock"
flock -n 9 || { log "en annan körning pågår"; exit 0; }

api=$(curl -fsSL --max-time 60 -H 'Accept: application/vnd.github+json' \
  "https://api.github.com/repos/$REPO/releases/latest")
tag=$(printf '%s' "$api" | grep -o '"tag_name": *"[^"]*"' | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')
url=$(printf '%s' "$api" | grep -o '"browser_download_url": *"[^"]*/augat-[^"/]*\.zip"' | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')
digest=$(printf '%s' "$api" | grep -o '"digest": *"sha256:[0-9a-f]*"' | head -n1 | sed 's/.*sha256:\([0-9a-f]*\)"$/\1/' || true)

# Taggen blir ett katalognamn: släpp bara igenom vX.Y.Z.
printf '%s' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' || { log "oväntad tagg: '$tag'"; exit 1; }
case "$url" in
  https://github.com/"$REPO"/releases/download/"$tag"/augat-*.zip) ;;
  *) log "oväntad adress till zip-filen: '$url'"; exit 1 ;;
esac

if [ "$(readlink current 2>/dev/null || true)" = "releases/$tag" ]; then
  exit 0   # redan publicerad
fi

if [ ! -f "releases/$tag/index.html" ]; then
  log "hämtar $tag"
  tmp=$(mktemp -d "$BASE/releases/.tmp-XXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --max-time 900 -o "$tmp/site.zip" "$url"
  if [ -n "$digest" ]; then
    echo "$digest  $tmp/site.zip" | sha256sum -c --quiet - || { log "fel kontrollsumma för $tag"; exit 1; }
  fi
  mkdir "$tmp/site"
  unzip -q "$tmp/site.zip" -d "$tmp/site"
  for f in index.html sw.js db/augat.sqlite; do
    [ -f "$tmp/site/$f" ] || { log "$f saknas i zip-filen för $tag"; exit 1; }
  done
  chmod -R u=rwX,go=rX "$tmp/site"
  rm -rf "releases/$tag"
  mv "$tmp/site" "releases/$tag"
fi

ln -sfn "releases/$tag" current.new
mv -T current.new current
log "publicerade $tag"

# Städa: behåll de KEEP senaste versionerna, men aldrig den som visas.
ls -1dt releases/v* 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
  [ "$old" = "releases/$tag" ] || { rm -rf "$old"; log "tog bort $old"; }
done
