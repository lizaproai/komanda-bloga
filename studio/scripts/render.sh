#!/usr/bin/env bash
# bash scripts/render.sh <имя>            — собрать готовый ролик и версию для телефона
# bash scripts/render.sh kadr <имя> <сек> — один кадр для проверки (картинка)
set -euo pipefail
cd "$(dirname "$0")/.."
BROWSER=()
[ -x /opt/pw-browsers/chromium ] && BROWSER=(--browser-executable /opt/pw-browsers/chromium)
OUT=../video/gotovo
mkdir -p "$OUT"
if [ "${1:-}" = "kadr" ]; then
  N="$2"; S="${3:-1}"
  F=$(python3 -c "print(int(float('$S')*30))")
  npx remotion still src/index.ts Reel "$OUT/$N-kadr-$S.png" --props="public/rabota/$N/montazh.json" --frame="$F" "${BROWSER[@]}" --log=error
  echo "$OUT/$N-kadr-$S.png"
  exit 0
fi
N="$1"
npx remotion render src/index.ts Reel "$OUT/$N.mp4" --props="public/rabota/$N/montazh.json" "${BROWSER[@]}" --log=error
# лёгкая версия для отправки на телефон (до ~30 МБ на минуту)
ffmpeg -y -v error -i "$OUT/$N.mp4" -c:v libx264 -preset medium -crf 23 -maxrate 4M -bufsize 8M -c:a aac -b:a 160k -movflags +faststart "$OUT/$N-telefon.mp4"
ls -lh "$OUT/$N.mp4" "$OUT/$N-telefon.mp4"
