#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 partition_city_model.py
printf '\n按 Enter 關閉…'; read -r _
