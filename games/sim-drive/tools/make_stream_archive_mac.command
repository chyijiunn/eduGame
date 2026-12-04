#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 - <<'PY'
import pathlib, shlex, sys
from make_stream_archive import run
try:
    s=input('拖入原本的城市 ZIP，按 Enter：').strip()
    p=pathlib.Path(shlex.split(s)[0]).expanduser() if not pathlib.Path(s).exists() else pathlib.Path(s)
    cols=int(input('起始東西區塊數：')); rows=int(input('起始南北區塊數：'))
    fmt=input('格式 pmtiles / json（預設 pmtiles）：').strip() or 'pmtiles'
    if fmt not in ('pmtiles','json'):raise ValueError('格式不正確')
    run(p,pathlib.Path.home()/'Downloads'/(p.stem+'_dynamic'),cols,rows,fmt=fmt)
except Exception as e:
    print('未完成：',e);sys.exit(1)
PY
printf '\n按 Enter 關閉…'; read -r _
