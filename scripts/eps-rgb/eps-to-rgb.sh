#!/bin/zsh
# Saves every CMYK EPS in a folder again in RGB (EPS 10) with Illustrator,
# into <folder>/rgb/. Originals stay as they are; RGB files are skipped.
#   scripts/eps-rgb/eps-to-rgb.sh "/Volumes/SSD/vectors/M 1226"
set -e
if [[ -z "$1" || ! -d "$1" ]]; then
  echo "Usage: $0 <folder with EPS files>" >&2
  exit 1
fi
folder="$(cd "$1" && pwd)"
script="$(cd "$(dirname "$0")" && pwd)/eps-to-rgb.jsx"
osascript - "$script" "$folder" <<'APPLESCRIPT'
on run argv
  tell application id "com.adobe.illustrator"
    return do javascript ((POSIX file (item 1 of argv)) as alias) with arguments {item 2 of argv}
  end tell
end run
APPLESCRIPT
