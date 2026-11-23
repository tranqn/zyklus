#!/bin/sh
# Encode rendered frames into web/native clips:
#   tools/anim3d/encode.sh <exercise> [light|dark]
# H.264 MP4 (plays everywhere), HEVC MP4 tagged hvc1 (smaller, Apple + modern Android) and a
# JPEG poster (first frame) for reduced motion. Output: public/anim3d/<exercise>-<theme>.*
set -eu
name=$1
theme=${2:-light}
here=$(cd "$(dirname "$0")" && pwd)
src="$here/.work/$name-$theme"
out="$here/../../public/anim3d"
mkdir -p "$out"
ffmpeg -loglevel error -y -framerate 30 -i "$src/%04d.png" -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -movflags +faststart -an "$out/$name-$theme.mp4"
ffmpeg -loglevel error -y -framerate 30 -i "$src/%04d.png" -c:v libx265 -preset slow -crf 26 -tag:v hvc1 -pix_fmt yuv420p -movflags +faststart -an -x265-params log-level=error "$out/$name-$theme.hevc.mp4"
ffmpeg -loglevel error -y -i "$src/0000.png" -q:v 4 "$out/$name-$theme.jpg"
ls -l "$out/$name-$theme".* | awk '{printf "%7.0f KB  %s\n", $5/1024, $9}'
