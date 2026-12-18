#!/usr/bin/env bash
# Установка студии монтажа. Безопасно запускать повторно.
set -euo pipefail
cd "$(dirname "$0")/studio"
command -v ffmpeg >/dev/null || { (apt-get update -qq && apt-get install -y -qq ffmpeg) >/dev/null 2>&1 || sudo apt-get install -y -qq ffmpeg; }
[ -d node_modules/remotion ] || { npm ci --no-audit --no-fund --loglevel=error || npm install --no-audit --no-fund --loglevel=error; }
if [ ! -x .venv/bin/python ]; then python3 -m venv .venv; fi
.venv/bin/pip install -q -r requirements.txt
echo "Студия готова: ffmpeg $(ffmpeg -version | head -1 | cut -d' ' -f3), node $(node -v), whisper OK"
