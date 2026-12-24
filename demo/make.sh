#!/bin/bash
# Films the demo and puts it together: demo/make.sh [output.mp4, docs/demo.mp4 if left out]. Needs ffmpeg, Python with numpy and scipy, and Playwright.
set -euo pipefail
cd "$(dirname "$0")/.."
export OUT=${OUT:-$PWD/demo-out}
scenes="opening ask shelf tidy private end"
[ -d dist ] || npx expo export --platform web
for s in $scenes; do [ -f "$OUT/$s.mp4" ] || node demo/film.mjs "$s"; done
for s in $scenes; do echo "file '$OUT/$s.mp4'"; done > "$OUT/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$OUT/list.txt" -c copy "$OUT/silent.mp4"
python3 demo/music.py "$OUT" $scenes
ffmpeg -y -loglevel error -i "$OUT/silent.mp4" -i "$OUT/music.wav" -map 0:v -map 1:a -c:v libx264 -preset slow -crf 21 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart -shortest "${1:-docs/demo.mp4}"

# A silent loop of the best ten seconds for the README, which cannot play a video from the repository.
piece() { echo "[0:v]trim=$1:$2,setpts=PTS-STARTPTS[$3];"; }
ffmpeg -y -loglevel error -i "$OUT/silent.mp4" -filter_complex "$(piece 4.95 7.9 a)$(piece 12.85 14.9 b)$(piece 15.1 17.7 c)$(piece 27.2 29.6 d)[a][b][c][d]concat=n=4,fps=20,scale=960:-1:flags=lanczos" -c:v libwebp_anim -quality 76 -compression_level 5 -loop 0 docs/images/demo.webp
