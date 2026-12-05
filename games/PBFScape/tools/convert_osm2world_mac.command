#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null; then echo '請先安裝 Python 3。'; else python3 convert_osm2world.py; fi
printf '\n按 Enter 關閉…'; read -r _
