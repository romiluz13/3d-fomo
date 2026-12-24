#!/bin/sh
# Renders 300 frames in short resumable pieces, then encodes film.mp4.
# usage: [HEAVY=/path/to/job-lock] [CHUNK=12] [SAMPLES=16] ./render.sh
set -eu
cd "$(dirname "$0")"
HEAVY=${HEAVY:-}
CHUNK=${CHUNK:-12}
SAMPLES=${SAMPLES:-16}
a=0
while [ "$a" -lt 300 ]; do
  b=$((a + CHUNK))
  [ "$b" -gt 300 ] && b=300
  todo=""
  f=$a
  while [ "$f" -lt "$b" ]; do
    [ -e "frames/f$(printf %04d "$f").png" ] || todo="$todo $f"
    f=$((f + 1))
  done
  if [ -n "$todo" ]; then
    $HEAVY blender -b --factory-startup --python-exit-code 1 --python boat.py -- \
      --out frames --res 1080 --samples "$SAMPLES" --frames $todo >> render.log 2>&1
    echo "frames to $b done $(date +%T)"
  fi
  a=$b
done
$HEAVY ffmpeg -y -v error -framerate 30 -start_number 0 -i frames/f%04d.png -frames:v 300 \
  -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p \
  -c:v libx264 -preset slow -crf 21 -maxrate 3500k -bufsize 7000k -g 300 \
  -color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 -movflags +faststart film.mp4
echo "film.mp4 $(date +%T)"
