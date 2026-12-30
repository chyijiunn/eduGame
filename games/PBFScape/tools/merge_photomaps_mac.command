#!/bin/bash
cd "$(dirname "$0")" || exit 1
printf '請輸入目標 photomap 資料夾的完整路徑（不要額外加引號）：\n'
IFS= read -r target
files=()
while true; do
  printf '輸入一個航照 ZIP 完整路徑；全部輸入後直接按 Enter：\n'
  IFS= read -r file
  [ -z "$file" ] && break
  files+=("$file")
done
[ ${#files[@]} -gt 0 ] || exit 1
python3 merge_photomaps.py "$target" "${files[@]}"
code=$?
printf '\n按 Enter 關閉。\n'; read -r
exit "$code"
