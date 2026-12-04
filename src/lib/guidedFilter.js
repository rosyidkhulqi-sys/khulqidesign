// The guided filter (He, Sun and Tang), color version: a soft map (the AI
// model's cutout mask, blown up from 320 px) is made to follow the edges of
// the photo itself, so the cut hugs a plate's rim or a tortilla's edge instead
// of a blurry outline. Each window fits the map as a linear function of the
// pixel's color; where the color changes (an edge) the map changes with it.
// Plain arrays, no DOM: runs anywhere.

// a box mean of radius r, in place-free form (returns a new array)
function boxMean(src, w, h, r) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  // rows
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) acc += src[row + x];
    for (let x = 0; x < w; x++) {
      const lo = Math.max(0, x - r);
      const hi = Math.min(w - 1, x + r);
      tmp[row + x] = acc / (hi - lo + 1);
      if (x + r + 1 < w) acc += src[row + x + r + 1];
      if (x - r >= 0) acc -= src[row + x - r];
    }
  }
  // columns
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) acc += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      const lo = Math.max(0, y - r);
      const hi = Math.min(h - 1, y + r);
      out[y * w + x] = acc / (hi - lo + 1);
      if (y + r + 1 < h) acc += tmp[(y + r + 1) * w + x];
      if (y - r >= 0) acc -= tmp[(y - r) * w + x];
    }
  }
  return out;
}

/**
 * rgba: the guide picture's RGBA bytes (w x h); p: the map, 0-1, w x h.
 * r: the window's radius in pixels; eps: how much a window may smooth over
 * small color changes (with colors 0-1; 1e-4 follows every edge, 1e-2 only
 * strong ones). Returns the refined map, 0-1.
 */
export function guidedFilter(rgba, p, w, h, r, eps) {
  const n = w * h;
  const R = new Float32Array(n);
  const G = new Float32Array(n);
  const B = new Float32Array(n);
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    R[i] = rgba[k] / 255;
    G[i] = rgba[k + 1] / 255;
    B[i] = rgba[k + 2] / 255;
  }
  const mul = (a, b) => {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = a[i] * b[i];
    return o;
  };
  const mR = boxMean(R, w, h, r);
  const mG = boxMean(G, w, h, r);
  const mB = boxMean(B, w, h, r);
  const mP = boxMean(p, w, h, r);
  const mRP = boxMean(mul(R, p), w, h, r);
  const mGP = boxMean(mul(G, p), w, h, r);
  const mBP = boxMean(mul(B, p), w, h, r);
  const mRR = boxMean(mul(R, R), w, h, r);
  const mRG = boxMean(mul(R, G), w, h, r);
  const mRB = boxMean(mul(R, B), w, h, r);
  const mGG = boxMean(mul(G, G), w, h, r);
  const mGB = boxMean(mul(G, B), w, h, r);
  const mBB = boxMean(mul(B, B), w, h, r);

  // per window: a = (cov(I) + eps)^-1 cov(I, p), b = mean(p) - a . mean(I)
  const aR = new Float32Array(n);
  const aG = new Float32Array(n);
  const aB = new Float32Array(n);
  const bb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const cRP = mRP[i] - mR[i] * mP[i];
    const cGP = mGP[i] - mG[i] * mP[i];
    const cBP = mBP[i] - mB[i] * mP[i];
    const rr = mRR[i] - mR[i] * mR[i] + eps;
    const rg = mRG[i] - mR[i] * mG[i];
    const rb = mRB[i] - mR[i] * mB[i];
    const gg = mGG[i] - mG[i] * mG[i] + eps;
    const gb = mGB[i] - mG[i] * mB[i];
    const b2 = mBB[i] - mB[i] * mB[i] + eps;
    // the symmetric 3x3 inverse, by cofactors
    const i00 = gg * b2 - gb * gb;
    const i01 = gb * rb - rg * b2;
    const i02 = rg * gb - gg * rb;
    const i11 = rr * b2 - rb * rb;
    const i12 = rb * rg - rr * gb;
    const i22 = rr * gg - rg * rg;
    const det = rr * i00 + rg * i01 + rb * i02;
    const inv = det > 1e-12 ? 1 / det : 0;
    const a0 = (i00 * cRP + i01 * cGP + i02 * cBP) * inv;
    const a1 = (i01 * cRP + i11 * cGP + i12 * cBP) * inv;
    const a2 = (i02 * cRP + i12 * cGP + i22 * cBP) * inv;
    aR[i] = a0;
    aG[i] = a1;
    aB[i] = a2;
    bb[i] = mP[i] - a0 * mR[i] - a1 * mG[i] - a2 * mB[i];
  }
  const maR = boxMean(aR, w, h, r);
  const maG = boxMean(aG, w, h, r);
  const maB = boxMean(aB, w, h, r);
  const mb = boxMean(bb, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    q[i] = Math.max(0, Math.min(1, maR[i] * R[i] + maG[i] * G[i] + maB[i] * B[i] + mb[i]));
  }
  return q;
}
