#!/bin/sh
# Sound and picture together: sh scripts/film-join.sh draft|final. Loudness as X and YouTube play it.
set -e
python scripts/film-sound.py film/sounds.json film/sound.wav
ffmpeg -y -loglevel error -i "film/$1-silent.mp4" -i film/sound.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart "film/battlefield-$1.mp4"
ls -la "film/battlefield-$1.mp4"
