#!/usr/bin/env sh
# FractalForge: start the local server and open http://localhost:8000
cd "$(dirname "$0")" || exit 1
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=$(command -v python3 || command -v python); fi
[ -n "$PY" ] || { echo "[FractalForge] Python 3.11+ not found"; exit 1; }
exec "$PY" scripts/ffctl.py start "$@"
