#!/usr/bin/env bash
# Copies the drum and guitar samples the score plays from this Mac's Logic Pro library
# into ads/out/audio/s and finds each hit in them. They are Apple's: never commit them.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
mkdir -p "$here/../out/audio/s"
cd "$here/../out"

exs="/Library/Application Support/Logic/EXS Factory Samples"
drums="$exs/Drum Kit Designer Consolidated"
copy() { afconvert -f WAVE -d LEI16@44100 "$1" "audio/s/$2.wav"; }

copy "$exs/07 Guitars/02 Acoustic Guitars/Acoustic Guitar_consolidated.caf" guitar
copy "$drums/Drum Kit Designer Claps/AP v1 Claps_consolidated.caf" claps1
copy "$drums/Drum Kit Designer Claps/AP v3 Claps_consolidated.caf" claps3
copy "$drums/Drum Kit Designer Shaker/AP v1 Shaker_consolidated.caf" shaker
copy "$drums/Drum Kit Designer Tambourine/AP v1 Tambourine_consolidated.caf" tamb
copy "$drums/Drum Kit Designer/Stereo/SoCal Kit Kick_consolidated.caf" kick
copy "$drums/Drum Kit Designer/Stereo/SoCal Kit Toms_consolidated.caf" toms
copy "$drums/Drum Kit Designer Sticks/AP v1 Sticks_consolidated.caf" sticks
copy "$drums/Drum Kit Designer/Stereo/SoCal Kit Snare_consolidated.caf" snare
python "$here/slice.py"
