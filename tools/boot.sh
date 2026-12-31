#!/bin/bash
# The letters in the opening picture (index.html), cut out of the two fonts so they weigh next to nothing and are there before
# anything else is. Prints the two @font-face lines: paste them over the ones in index.html.
#
#   python3 -m venv v && v/bin/pip install fonttools brotli && PATH=v/bin:$PATH bash tools/boot.sh
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
cut() { pyftsubset "node_modules/@fontsource/$1" --text="$2" --flavor=woff2 --layout-features=kern --no-hinting --desubroutinize --name-IDs='' --output-file="$T/$3"; }
cut anton/files/anton-latin-400-normal.woff2 'ABCDEFGHIJKLMNOPQRSTUVWXYZ .’' B1
cut permanent-marker/files/permanent-marker-latin-400-normal.woff2 'BOX LACROSSE. NO MERCY.' B2
for f in B1 B2; do echo "@font-face { font-family: $f; src: url(data:font/woff2;base64,$(base64 -w0 "$T/$f")) format('woff2'); }"; done
