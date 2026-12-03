#!/usr/bin/env bash
# Host flow test of the REAL hub game file entite_hub/game09.h against stubs (tools/sim_v09). No board needed.
set -e; cd "$(dirname "$0")"
CXX="${CXX:-$(command -v g++ || echo "/home/box/opt/zig-venv/bin/python -m ziglang c++")}"
B=$(mktemp -d); cp sim_v09/*.h sim_v09/*.cpp "$B"/; cp ../entite_hub/game09.h "$B"/
$CXX -std=c++17 -O1 -Wall -Wno-unused-function -Wno-unused-variable -I"$B" -I../libraries/EntiteV09/src -I../libraries/EntiteLink/src -I../libraries/EntitePuzzles/src -I../libraries/EntiteGame/src "$B/sim_v09.cpp" -o "$B/sim" && "$B/sim"
