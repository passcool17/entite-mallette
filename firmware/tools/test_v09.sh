#!/usr/bin/env bash
# Native tests of the v0.9 cores (EntiteV09.h). No board needed.
set -e; cd "$(dirname "$0")"
CXX="${CXX:-$(command -v g++ || echo "/home/box/opt/zig-venv/bin/python -m ziglang c++")}"
$CXX -std=c++17 -O1 -Wall -Wextra -I../libraries/EntiteV09/src test_v09.cpp -o /tmp/entite_test_v09
/tmp/entite_test_v09
