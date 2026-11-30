#!/usr/bin/env bash
# Host simulation of every puzzle (EntitePuzzles.h + EntiteGame.h). Exit 0 = all checks pass.
set -e; cd "$(dirname "$0")"
CXX="${CXX:-$(command -v g++ || echo "/home/box/opt/zig-venv/bin/python -m ziglang c++")}"
$CXX -std=c++17 -O2 -Wall -I../libraries/EntiteGame/src -I../libraries/EntitePuzzles/src -I../libraries/EntiteText/src test_puzzles.cpp -o /tmp/entite_test_puzzles
/tmp/entite_test_puzzles
