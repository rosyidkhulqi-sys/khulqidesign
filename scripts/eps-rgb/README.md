# EPS to RGB

Fixes vector pairs (EPS + JPG) made in a CMYK document. Safari can't read a
CMYK JPG, so the admin upload fails on it; the EPS is saved in RGB too so
the pair matches.

```sh
scripts/eps-rgb/eps-to-rgb.sh "/Volumes/SSD 990 EVO+ 1 TB/vectors/M 1226"
```

What it does, with Illustrator, into a `rgb/` folder beside the files:

- every CMYK EPS is saved again in RGB, as EPS 10 (what microstocks ask for);
- a CMYK JPG with the same name is exported again from the RGB artwork, at
  the same width, and gets the original's title, description and keywords
  (XMP and IPTC, copied with exiftool), so the upload reads them as before.

The originals are never changed, and EPS and JPG already in RGB are left
alone. At the end it prints what was converted and which files failed.
Upload the files in `rgb/` (with any RGB pairs from the folder itself).

Check a few results in Illustrator first: a CMYK to RGB switch can shift
some colors slightly (rich blacks, bright greens).
