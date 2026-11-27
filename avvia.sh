#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")" || exit 1

IS_TERMUX=0
[ -n "$PREFIX" ] && [ "${PREFIX#*com.termux}" != "$PREFIX" ] && IS_TERMUX=1

HERE=$(pwd -P)
if [ "$IS_TERMUX" = 1 ] && case "$HERE" in /storage/*|/sdcard/*|/mnt/*) true;; *) false;; esac; then
  DEST="$HOME/$(basename "$HERE")"
  if [ -e "$DEST" ]; then
    echo "$DEST esiste già. Usa: cd $DEST && bash avvia.sh"
    exit 1
  fi
  mkdir -p "$DEST" && cp -r . "$DEST"/ && rm -rf "$DEST/node_modules" || { echo "Impossibile spostare la cartella."; exit 1; }
  echo "Cartella spostata in $DEST"
  exec bash "$DEST/avvia.sh"
fi

if [ "$IS_TERMUX" = 1 ]; then
  NEED=""
  command -v node >/dev/null || NEED="$NEED nodejs-lts"
  command -v ffmpeg >/dev/null || NEED="$NEED ffmpeg"
  [ -f "$PREFIX/share/fonts/TTF/DejaVuSans-Bold.ttf" ] || NEED="$NEED ttf-dejavu"
  if [ -n "$NEED" ]; then
    echo "Installazione$NEED"
    pkg update -y && pkg upgrade -y && pkg install -y $NEED || { echo "Impossibile installare:$NEED"; exit 1; }
  fi
else
  command -v node >/dev/null || { echo "Node.js 20 o versione successiva non è installato."; exit 1; }
  command -v ffmpeg >/dev/null || { echo "ffmpeg non è installato."; exit 1; }
fi

if ! node -v >/dev/null 2>&1; then
  echo "Node.js è installato, ma non può essere avviato."
  if [ "$IS_TERMUX" = 1 ]; then
    echo "Esegui: pkg update && pkg upgrade -y"
    echo "Poi apri di nuovo il bot con: bash avvia.sh"
  fi
  exit 1
fi

if ! ffmpeg -version >/dev/null 2>&1; then
  echo "ffmpeg è installato, ma non può essere avviato."
  [ "$IS_TERMUX" = 1 ] && echo "Run: pkg update && pkg upgrade -y"
  exit 1
fi

check_update() {
  [ -n "$BOT_NO_UPDATE_CHECK" ] && return
  [ -d .git ] && command -v git >/dev/null && [ -t 0 ] || return
  echo "Controllo degli aggiornamenti..."
  if command -v timeout >/dev/null; then
    timeout 20 git fetch -q origin 2>/dev/null || { echo "Impossibile controllare gli aggiornamenti."; return; }
  else
    git fetch -q origin 2>/dev/null || { echo "Impossibile controllare gli aggiornamenti."; return; }
  fi
  local upstream behind answer old_head
  upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null) || return
  behind=$(git rev-list --count "HEAD..$upstream" 2>/dev/null)
  if [ "${behind:-0}" -eq 0 ]; then
    echo "Il bot è aggiornato."
    return
  fi
  echo ""
  echo "È disponibile un aggiornamento del bot ($behind modifiche):"
  git log --format='  - %s' -n 10 "HEAD..$upstream"
  while true; do
    printf "Vuoi aggiornare adesso? Scrivi sì o no e premi Invio: "
    read -r answer || answer=no
    case "$answer" in
      y|Y|yes|Yes|YES|s|S|si|Si|SI|sì|Sì|SÌ) break ;;
      n|N|no|No|NO)
        echo "Aggiornamento annullato. Lo chiederò di nuovo al prossimo avvio."
        return ;;
      *) echo "Scrivi sì o no." ;;
    esac
  done
  old_head=$(git rev-parse HEAD)
  if ! git pull --ff-only -q; then
    echo "Impossibile aggiornare. Se hai modificato i file del bot, salva una copia ed eliminali, oppure reinstalla il bot."
    return
  fi
  if ! git diff --quiet "$old_head" HEAD -- package.json package-lock.json; then
    echo "Installazione delle nuove dipendenze..."
    npm install --omit=dev --no-audit --no-fund || echo "Impossibile installare le dipendenze. Controlla la connessione Internet."
  fi
  echo "Bot aggiornato."
  BOT_NO_UPDATE_CHECK=1 exec bash avvia.sh
}
check_update

NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "È richiesto Node.js 20 o una versione successiva."
  [ "$IS_TERMUX" = 1 ] && echo "Usa: pkg upgrade -y nodejs-lts"
  exit 1
fi

if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libwebp; then
  echo "ffmpeg non include libwebp; gli sticker non funzioneranno."
fi

if ! command -v yt-dlp >/dev/null && [ ! -x bin/yt-dlp ] && [ -z "$YTDLP_PATH" ]; then
  if [ "$IS_TERMUX" = 1 ]; then
    echo "Facoltativo: per creare sticker dai link (#adesivo <link>), installa yt-dlp: pkg install -y yt-dlp"
  else
    echo "Facoltativo: per creare sticker dai link (#adesivo <link>), installa yt-dlp."
  fi
fi

MISSING=$(node -e '
  const deps = Object.keys(require("./package.json").dependencies || {});
  const fs = require("fs");
  console.log(deps.filter((d) => !fs.existsSync(`node_modules/${d}/package.json`)).join(" "));
')
if [ -n "$MISSING" ]; then
  echo "Installazione delle dipendenze..."
  npm install --omit=dev --no-audit --no-fund || { echo "Impossibile installare le dipendenze. Controlla la connessione Internet."; exit 1; }
fi

command -v termux-wake-lock >/dev/null && termux-wake-lock

export FFMPEG_MAX_CONCURRENT="${FFMPEG_MAX_CONCURRENT:-3}"

[ -t 1 ] && { clear 2>/dev/null || printf '\033c'; }

while true; do
  node index.js
  echo "Il bot si è chiuso. Riavvio tra 5 s (Ctrl+C per uscire)."
  sleep 5
done
