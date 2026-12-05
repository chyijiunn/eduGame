#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 import_photomap.py
printf '\n按 Enter 關閉…'; read -r _
