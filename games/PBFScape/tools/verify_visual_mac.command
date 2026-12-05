#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 -c 'import shlex,subprocess,sys; v=shlex.split(input("拖入 visual 資料夾：")); c=shlex.split(input("拖入城市 manifest.json（直接 Enter 略過）：")); sys.exit(subprocess.call([sys.executable,"verify_visual.py",v[0]]+(["--city",c[0]] if c else [])))'
printf '\n按 Enter 關閉…'; read -r _
