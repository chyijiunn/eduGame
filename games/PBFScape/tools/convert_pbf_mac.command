#!/bin/bash
# Run only locally. No package installation, network or source modifications.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null || ! command -v osmium >/dev/null || ! command -v node >/dev/null; then
  echo '需要 Python 3、Osmium Tool 與 Node.js。若已安裝 Homebrew，請先在終端機執行：'
  echo 'brew install python osmium-tool node'
else
  python3 pbf_convert.py
fi
printf '\n按 Enter 關閉…'; read -r _
