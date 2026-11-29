# Mockup kits

Create doesn't open a mockup's PSD each time: each mockup gets a **kit**, the
pieces Create needs to place a design on it the way Photoshop does. The kit is
made once, on /admin when the mockup is uploaded (see "On /admin"); the
Python here is the reference it was checked against.

From the PSD (made by the rules in the mockup folder's `_old/BRIEF.md`):

- every `Your Design - X` smart object: its content size, its 4×4 Bézier warp
  mesh (Photoshop's custom warp, or a flat grid for none), the document quad
  its bounds map to (perspective), blend and opacity, and its layer mask
  together with any group masks and opacities around it;
- `Reflection - X` copies, which show design X;
- the `Shading` / `Gloss` / `Light` layers clipped to each design (Multiply or
  Screen), drawn only where the design is;
- the `Occluder` layers, drawn over everything;
- each design's sample (the PSD's own demo), so a mockup opens filled in.

The base photo is the mockup folder's PNG (the clean scene).

## Files

```
kit/
  kit.json          size, designs, slots (mesh, quad, box, blend, mask, clips), occluders
  base.jpg          the scene, 2800 px wide
  s<i>-mask.png     slot i's mask, cropped to its box
  s<i>-c<j>.png     slot i's clipped Shading / Gloss, cropped to its box
  d<n>-sample.png   design n's sample
  occluders.png     everything in front of the designs
```

Mesh points are in the design's own space (`bounds`); `quad` and `box` are in
kit pixels. A design point (u, v) goes through the Bézier mesh, then the
perspective map from `bounds` to `quad`.

## The Python reference

Not needed to publish a mockup any more: use it to check a tricky PSD, or the
browser builder after a change. Needs Python 3 with `pillow`, `psd-tools`, `numpy`, `opencv-python-headless`
(a virtualenv outside the repo).

```
python kit.py  path/to/mockup.psd  out/kit  --export          # write the kit
python kit.py  path/to/mockup.psd  out/     --check           # PSD render vs Photoshop's JPG
python kitrender.py out/kit path/to/mockup.jpg out/check.jpg  # render from the kit alone
```

`--check` and `kitrender.py` print the mean difference from Photoshop's
preview (0 to 255). The first nine mockups (MK AI 1126) all came out under 2:
the same picture.

## On /admin

The Mockups tab makes the kit itself: drop the PSD, the JPG and the clean
scene PNG of one name. The kit is built in the browser, shown as "Create kit:
N design areas · Preview", and goes up with the mockup on Publish (kit.json
last; a Premium mockup's public base watermarked, the clean one in
private-files) and the asset is marked `has_kit`. A kit with a problem is
left out and the reason shown; the mockup still publishes. Python stays as
the accuracy check.

## The browser kit builder

`src/lib/mockupKit.js` builds the same kit from the PSD and the PNG in the
browser (ag-psd), so a new mockup needs no Python. `check-kit.mjs` builds a
mockup folder's kit with it, compares kit.json with the Python kit in its
`kit/` folder, and renders both against Photoshop's JPG:

```
node check-kit.mjs  <repo>  path/to/mockup-folder  out/dir
```

On the first nine mockups every kit.json matched (07's mask box sits one
pixel lower, from float rounding) and the renders differ from Photoshop as
little as Python's (0.61 to 1.85).

## The browser renderer

`src/lib/mockupRender.js` draws a mockup from its kit in the browser with the
same steps (`loadKit`, `renderMockup`). It takes `makeCanvas` and `loadImage`
from the caller, so it also runs in Node for checking:

```
npm i --no-save @napi-rs/canvas      # in a scratch folder, not the app
node test-render.mjs ../../src/lib/mockupRender.js path/to/kit out.png
```

The first kits rendered this way match Photoshop as closely as the Python
render (mean difference 0.8 to 1.4), in 16 to 70 ms each.
