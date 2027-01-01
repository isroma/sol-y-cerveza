#!/usr/bin/env bash
# Puts the film together from ads/out: captions on every frame, the mix at its final level,
# and two files, full quality and one small enough to share.
#
#   ads/export.sh <name>
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$here/out"
name=${1:?usage: ads/export.sh <name>}

rm -rf comp
python "$here/captions/composite.py" frames comp
seconds=$(python -c "import os; print(len(os.listdir('comp')) / 12)")
ffmpeg -v error -y -i audio/mix.wav -af "volume=3.8dB,alimiter=limit=0.64:attack=4:release=60:level=0:latency=1,aresample=48000" audio/master.wav

input=(-framerate 12 -i comp/%04d.jpg -i audio/master.wav -t "$seconds")
codec=(-r 24 -pix_fmt yuv420p -c:v libx264 -preset medium -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 192k -movflags +faststart)
range="scale=out_color_matrix=bt709:out_range=tv"
ffmpeg -v error -y "${input[@]}" "${codec[@]}" -vf "$range" -crf 20 -maxrate 14M -bufsize 28M "$name.mp4"
ffmpeg -v error -y "${input[@]}" "${codec[@]}" -vf "hqdn3d=2:1.5:3:3,$range" -crf 21 -maxrate 3700k -bufsize 7400k "$name-share.mp4"
ls -lh "$name.mp4" "$name-share.mp4"
