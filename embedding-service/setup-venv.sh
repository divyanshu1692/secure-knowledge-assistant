#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PYTHON="${PYTHON:-python3.12}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then
  echo "Need Python 3.12 (found: $(command -v python3 || echo none)). Set PYTHON=python3.12" >&2
  exit 1
fi

"$PYTHON" -m venv .venv
source .venv/bin/activate
pip install -U pip
pip install -r requirements.txt
python -c "from fastembed import TextEmbedding; print('fastembed ok')"
echo "Run: source .venv/bin/activate && uvicorn main:app --host 127.0.0.1 --port 8000"