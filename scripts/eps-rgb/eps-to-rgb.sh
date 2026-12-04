#!/bin/zsh
# Saves every CMYK EPS in a folder again in RGB (EPS 10) with Illustrator,
# into <folder>/rgb/; a CMYK JPG preview beside it (which Safari can't read)
# is exported again as RGB at the same width, its title and keywords copied
# over. Originals stay as they are; RGB files are skipped.
#   scripts/eps-rgb/eps-to-rgb.sh "/Volumes/SSD/vectors/M 1226"
set -e
if [[ -z "$1" || ! -d "$1" ]]; then
  echo "Usage: $0 <folder with EPS files>" >&2
  exit 1
fi
folder="$(cd "$1" && pwd)"
script="$(cd "$(dirname "$0")" && pwd)/eps-to-rgb.jsx"

# the CMYK JPGs that have an EPS of the same name: base, file name, width
redo=""
for eps in "$folder"/*.(eps|EPS)(N); do
  base="${${eps:t}%.*}"
  for jpg in "$folder/$base".(jpg|jpeg|JPG|JPEG)(N); do
    read -r parts width <<< "$(exiftool -s3 -ColorComponents -ImageWidth "$jpg" | tr '\n' ' ')"
    [[ "$parts" == "4" ]] && redo+="$base"$'\t'"${jpg:t}"$'\t'"$width"$'\n'
  done
done

osascript - "$script" "$folder" "$redo" <<'APPLESCRIPT'
on run argv
  tell application id "com.adobe.illustrator"
    return do javascript ((POSIX file (item 1 of argv)) as alias) with arguments {item 2 of argv, item 3 of argv}
  end tell
end run
APPLESCRIPT

# title, description and keywords from each original JPG (not its CMYK profile)
while IFS=$'\t' read -r base name width; do
  [[ -n "$name" ]] || continue
  # Illustrator writes spaces in an exported name as hyphens: back to the
  # EPS's own name, so the pair still matches
  dashed="${name// /-}"
  [[ ! -f "$folder/rgb/$name" && -f "$folder/rgb/$dashed" ]] && mv "$folder/rgb/$dashed" "$folder/rgb/$name"
  [[ -f "$folder/rgb/$name" ]] || continue
  exiftool -q -overwrite_original -tagsFromFile "$folder/$name" -XMP:all -IPTC:all "$folder/rgb/$name"
done <<< "$redo"
