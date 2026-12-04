# EPS to RGB

Saves every CMYK EPS in a folder again in RGB with Illustrator, as EPS 10
(the version microstocks ask for), into a `rgb/` folder beside them. The
originals are never changed; EPS files already in RGB are skipped.

```sh
scripts/eps-rgb/eps-to-rgb.sh "/Volumes/SSD 990 EVO+ 1 TB/vectors/M 1226"
```

At the end it prints how many were converted, how many were already RGB
and which failed (with the reason). Illustrator must be installed; it opens
and closes each file on its own, with alerts turned off while it runs.

Check a few results in Illustrator before replacing the originals: a CMYK
to RGB switch can shift some colors slightly (rich blacks, bright greens).
