#!/usr/bin/env bash
# show.sh <folder> : every picture in it, small, written out in the log as text. For whoever can read the log of a run but not get at
# the zip the pictures go in (`base64 -d` what's between BEGIN and END).
for f in "$1"/*.png "$1"/*.jpg; do
  [ -f "$f" ] || continue
  t="$(mktemp -d)/s.jpg"
  if command -v sips >/dev/null; then
    sips -Z 900 -s format jpeg -s formatOptions 55 "$f" --out "$t" >/dev/null
  else
    python3 -c 'import PIL' 2>/dev/null || python3 -m pip install -q --break-system-packages pillow
    python3 -c 'import sys; from PIL import Image; i = Image.open(sys.argv[1]).convert("RGB"); i.thumbnail((900, 900)); i.save(sys.argv[2], quality=55)' "$f" "$t"
  fi
  n="$(basename "$(dirname "$f")")-$(basename "${f%.*}")"
  echo "::group::$n"
  echo "BEGIN $n"
  base64 <"$t" | tr -d '\n' | fold -w 3000
  echo
  echo "END $n"
  echo "::endgroup::"
done
