#!/bin/sh
# contact sheet: sh scripts/sheet.sh <outdir> <cols> t1 t2 ...   (4 browsers side by side)
O=$1; C=$2; shift 2; rm -rf "$O"; mkdir -p "$O"
echo "$@" | tr ' ' '\n' | awk -v o="$O" '{print > (o "/l" NR%4)}'
for i in 0 1 2 3; do [ -f "$O/l$i" ] && node scripts/shot.mjs "$O" --n ${N:-8} --scale ${S:-0.22} $(cat "$O/l$i") & done; wait
ffmpeg -y -v error -pattern_type glob -i "$O/t*.png" -vf "tile=${C}x$(( ($# + C - 1) / C )):padding=6:color=0x222222" -frames:v 1 "$O/sheet.png"
