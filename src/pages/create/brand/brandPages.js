// A brand guideline as a deck of 1920 x 1080 pages, built from brandSource:
// the logo, its colors and fonts. Laid out as studio brand books are (Swiss,
// a grid, one subject per page), and made of ordinary Create objects (texts,
// shapes, pictures), so every slide can be edited. Copy the person must
// write is a [bracketed] placeholder.
import { FabricImage, Line, Rect, Shadow, StaticCanvas, Textbox } from "fabric";
import { loadImage, makeCanvas } from "../mockup/imageTools";
import { loadKit, renderMockup } from "../../../lib/mockupRender";
import { mockupKitUrl } from "../../../data/mockupKits";

export const GUIDE_BOARD = { w: 1920, h: 1080 };
const { w: W, h: H } = GUIDE_BOARD;
const M = 120; // outer margin
const INK = "#141414";
const PAPER = "#F6F5F2";
const MUTE = "#77736B";
const LINE = "#DCD8D0";
const RED = "#D7263D";
const UI = "Inter";

/* ---------- color ---------- */

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const isDark = (hex) => luminance(hex) < 0.35;
const saturation = (hex) => {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};
const cmykOf = (hex) => {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 100];
  return [r, g, b].map((v) => Math.round(((1 - v - k) / (1 - k)) * 100)).concat(Math.round(k * 100));
};

/* ---------- pictures ---------- */

// the logo in two tones, keeping every detail: its marks take `dark` and its
// near-white parts `light` (softly in between). A reversed logo is
// twoTone(logo, white, ink): thin gold lines and black text turn white, and a
// black badge with a white symbol turns white with an ink symbol.
async function twoTone(logo, dark, light) {
  const img = await loadImage(logo);
  const c = makeCanvas(img.width, img.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const [dr, dg, db] = rgbOf(dark);
  const [lr, lg, lb] = rgbOf(light);
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    // only near-white parts count as light (a white symbol inside a dark
    // badge); every color, gold or red or navy, is part of the mark
    const t = Math.min(1, Math.max(0, (lum - 0.82) / 0.1));
    px[i] = dr + (lr - dr) * t;
    px[i + 1] = dg + (lg - dg) * t;
    px[i + 2] = db + (lb - db) * t;
  }
  ctx.putImageData(data, 0, 0);
  return c.toDataURL("image/png");
}

// a picture no longer than max px, PNG (kept small: designs live in this
// browser until projects move to accounts)
async function sized(url, max) {
  const img = await loadImage(url);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = makeCanvas(img.width * s, img.height * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/* ---------- objects ---------- */

const text = (value, { left, top, width = 800, size = 24, weight = 400, color = INK, font = UI, align = "left", spacing = 0, lineHeight = 1.2 }) =>
  new Textbox(value, { left, top, width, fontSize: size, fontWeight: weight, fill: color, fontFamily: font, textAlign: align, charSpacing: spacing, lineHeight });

const box = (left, top, width, height, fill, extra = {}) =>
  new Rect({ left, top, width, height, fill, strokeWidth: 0, ...extra });

const rule = (x1, y1, x2, y2, color = LINE, width = 2, dash = null) =>
  new Line([x1, y1, x2, y2], { stroke: color, strokeWidth: width, strokeDashArray: dash, fill: null });

// a picture fitted whole into a box, centered
async function picture(url, left, top, width, height, extra = {}) {
  const img = await FabricImage.fromURL(url);
  const s = Math.min(width / img.width, height / img.height);
  img.set({ scaleX: s, scaleY: s, left: left + (width - img.width * s) / 2, top: top + (height - img.height * s) / 2, ...extra });
  return img;
}

/* ---------- page frame ---------- */

// every inner page: its section number and name on top, the brand and page
// number at the foot, as brand books mark them
function frame(objects, { section, title, brand, number, ground = PAPER }) {
  const ink = isDark(ground) ? PAPER : INK;
  const mute = isDark(ground) ? "#A8A39A" : MUTE;
  objects.push(
    text(section, { left: M, top: 64, width: 400, size: 18, weight: 600, color: mute, spacing: 120 }),
    text(title, { left: M, top: 132, width: 1100, size: 64, weight: 700, color: ink, lineHeight: 1.05 }),
    rule(M, H - 92, W - M, H - 92, isDark(ground) ? "#3A3833" : LINE, 1),
    text(brand, { left: M, top: H - 72, width: 600, size: 16, color: mute, spacing: 60 }),
    text(String(number).padStart(2, "0"), { left: W - M - 200, top: H - 72, width: 200, size: 16, color: mute, align: "right" }),
  );
  return { objects, ground };
}

/* ---------- the deck ---------- */

const SECTIONS = [
  ["01", "Introduction"],
  ["02", "Logo"],
  ["03", "Color"],
  ["04", "Typography"],
  ["05", "In use"],
];

// kits that show the logo in use (two free, one Premium)
const MOCKUPS = [
  { code: "KD-MK-5357232", title: "Takeaway cup and card", premium: false },
  { code: "KD-MK-1619140", title: "Ceramic mug", premium: false },
  { code: "KD-MK-4830050", title: "Paper bag and letterhead", premium: true },
];

// What goes on a mockup's design area: stationery (a letterhead, a card)
// gets a real layout, the logo small in its corner with the brand's name and
// [placeholder] lines; anything else (a cup, a mug, a bag) the logo alone.
const STATIONERY = /letter|sheet|card|paper(?! bag)|note/i;

function stationery(img, [w, h], { name, font, letter }) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const m = Math.round(Math.min(w, h) * 0.09);
  const lh = h * (letter ? 0.14 : 0.3);
  const ls = Math.min((w * 0.45) / img.width, lh / img.height);
  ctx.drawImage(img, m, m, img.width * ls, img.height * ls);
  ctx.fillStyle = INK;
  ctx.textBaseline = "top";
  if (letter) {
    // a letter: greeting, body lines, a contact footer
    const body = m + lh + h * 0.08;
    ctx.font = `600 ${Math.round(h * 0.04)}px "${font}", Inter, sans-serif`;
    ctx.fillText("[Dear customer,]", m, body);
    ctx.fillStyle = "#B9B4AB";
    const line = h * 0.032;
    for (let i = 0; i < 8; i++) ctx.fillRect(m, body + h * 0.08 + i * line * 1.9, (w - 2 * m) * (i % 3 === 2 ? 0.62 : 0.94), line * 0.55);
    ctx.fillStyle = INK;
    ctx.font = `${Math.round(h * 0.028)}px "${font}", Inter, sans-serif`;
    ctx.fillText(`[${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com]   [+00 000 000 000]`, m, h - m - h * 0.03);
  } else {
    // a card: name and title, contacts at the foot
    ctx.font = `700 ${Math.round(h * 0.085)}px "${font}", Inter, sans-serif`;
    ctx.fillText("[Your Name]", m, h - m - h * 0.34);
    ctx.font = `${Math.round(h * 0.055)}px "${font}", Inter, sans-serif`;
    ctx.fillStyle = MUTE;
    ctx.fillText("[Job title]", m, h - m - h * 0.23);
    ctx.fillStyle = INK;
    ctx.fillText(`[email@${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com]`, m, h - m - h * 0.1);
  }
  return c;
}

// the logo fitted whole into a design area, centered
function fittedLogo(img, [w, h]) {
  const c = makeCanvas(w, h);
  const s = Math.min(w / img.width, h / img.height);
  c.getContext("2d").drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  return c;
}

// a canvas as a small data URL, kept with the mockup for the Studio
function keep(canvas, max = 1200) {
  const s = Math.min(1, max / Math.max(canvas.width, canvas.height));
  const c = makeCanvas(canvas.width * s, canvas.height * s);
  c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

// the mockup with the logo (or stationery) on its design areas: its picture,
// and what the Studio needs to edit it again (kdMockup)
async function mockupWith(logo, m, { name, font }) {
  const { kit, images } = await loadKit(mockupKitUrl(m.code), loadImage, makeCanvas);
  const img = await loadImage(logo);
  const designs = kit.designs.map((d) => (STATIONERY.test(d.name)
    ? stationery(img, d.content, { name, font, letter: /letter|sheet/i.test(d.name) })
    : fittedLogo(img, d.content)));
  const out = renderMockup({ kit, images, designs, makeCanvas });
  const s = Math.min(1, 1600 / out.width);
  const small = makeCanvas(out.width * s, out.height * s);
  small.getContext("2d").drawImage(out, 0, 0, small.width, small.height);
  return {
    shot: small.toDataURL("image/jpeg", 0.86),
    kdMockup: {
      code: m.code,
      title: m.title,
      premium: m.premium,
      designs: designs.map((d) => ({ src: keep(d), s: 100, x: 0, y: 0 })),
      areas: kit.designs.map((d) => d.name),
    },
  };
}

/**
 * The guideline's pages as Create page JSON, from brandSource's result.
 * onStep(label) tells what's being made.
 */
export async function buildGuidePages(source, onStep = () => {}) {
  const brand = source.name;
  const fontA = source.fonts[0] ?? UI;
  const fontB = source.fonts[1] ?? fontA;
  // the brand's own colors, the most colorful first; ink and paper join as
  // neutrals
  const own = [...source.colors].sort((a, b) => saturation(b) - saturation(a));
  // a black-and-white logo has no brand color: its darkest color leads, and
  // the pages that show a brand-color ground leave it out
  const colorful = own.find((c) => saturation(c) > 0.25);
  const hasBrandColor = Boolean(colorful);
  const primary = colorful ?? [...own].sort((a, b) => luminance(a) - luminance(b))[0] ?? INK;
  const palette = [...new Set([primary, ...own.filter((c) => c !== primary)])].slice(0, 3);
  const neutrals = [INK, PAPER].filter((n) => !palette.includes(n.toLowerCase()));

  onStep("Preparing the logo");
  const logo = await sized(source.logo, 900);
  const white = await twoTone(logo, "#FFFFFF", INK);
  const black = await twoTone(logo, INK, "#FFFFFF");
  const onPrimary = isDark(primary) ? white : black;

  const pages = [];
  let n = 0;
  const page = (section, title, ground) => {
    n += 1;
    return frame([], { section, title, brand, number: n, ground });
  };

  // 1 cover
  n += 1;
  pages.push({
    ground: isDark(primary) ? primary : INK,
    objects: [
      await picture(white, M, 300, 900, 420),
      text("Brand guidelines", { left: M, top: 820, width: 900, size: 30, weight: 600, color: "#FFFFFF" }),
      text(`${brand} · [Version 1.0 · ${new Date().getFullYear()}]`, { left: M, top: 872, width: 1200, size: 22, color: "#D9D5CC" }),
      box(W - M - 16, 300, 16, 420, palette[1] ?? "#FFFFFF"),
    ],
  });

  // 2 contents
  onStep("Laying out the pages");
  {
    const p = page("Contents", "What's inside");
    SECTIONS.forEach(([no, name], i) => {
      const top = 330 + i * 110;
      p.objects.push(
        text(no, { left: M, top, width: 120, size: 40, weight: 300, color: primary }),
        text(name, { left: M + 160, top, width: 900, size: 40, weight: 600 }),
        rule(M, top + 82, W - M, top + 82),
      );
    });
    pages.push(p);
  }

  // 3 about
  {
    const p = page("01 — Introduction", `About ${brand}`);
    p.objects.push(
      text("[Write two or three sentences about what the brand does, for whom, and why it matters. This is the story the logo, colors and type all serve.]",
        { left: M, top: 340, width: 1040, size: 36, lineHeight: 1.35 }),
      text("Mission", { left: M, top: 690, width: 400, size: 18, weight: 600, color: MUTE, spacing: 100 }),
      text("[One line on what the brand sets out to do.]", { left: M, top: 730, width: 760, size: 26 }),
      text("Values", { left: 1000, top: 690, width: 400, size: 18, weight: 600, color: MUTE, spacing: 100 }),
      text("[Value one]\n[Value two]\n[Value three]", { left: 1000, top: 730, width: 700, size: 26, lineHeight: 1.4 }),
      box(W - M - 380, 330, 380, 300, primary),
      await picture(onPrimary, W - M - 340, 370, 300, 220),
    );
    pages.push(p);
  }

  // 4 primary logo
  {
    const p = page("02 — Logo", "Primary logo");
    p.objects.push(
      box(M, 300, W - 2 * M, 560, "#FFFFFF"),
      await picture(logo, M + 300, 360, W - 2 * M - 600, 440),
      text("The primary logo is the first choice wherever it fits. Use it in full color on light, quiet grounds, and keep its proportions as drawn.",
        { left: M, top: 880, width: 1100, size: 22, color: MUTE, lineHeight: 1.4 }),
    );
    pages.push(p);
  }

  // 5 variations
  {
    const p = page("02 — Logo", "Logo variations");
    const cw = (W - 2 * M - 60) / 3;
    const cards = [
      ["Full color", "#FFFFFF", logo, "For light grounds"],
      ["Reversed", INK, white, "For dark grounds and photos"],
      ["One color", "#FFFFFF", black, "For one-color print, stamps, engraving"],
    ];
    for (const [i, [name, ground, art, use]] of cards.entries()) {
      const left = M + i * (cw + 30);
      p.objects.push(
        box(left, 300, cw, 460, ground, { stroke: ground === "#FFFFFF" ? LINE : null, strokeWidth: ground === "#FFFFFF" ? 2 : 0 }),
        await picture(art, left + 60, 360, cw - 120, 340),
        text(name, { left, top: 790, width: cw, size: 26, weight: 600 }),
        text(use, { left, top: 832, width: cw, size: 20, color: MUTE }),
      );
    }
    pages.push(p);
  }

  // 6 clear space
  {
    const p = page("02 — Logo", "Clear space");
    const art = await picture(logo, 0, 0, 640, 300);
    const lw = art.getScaledWidth();
    const lh = art.getScaledHeight();
    const x = lh * 0.25; // the clear space: a quarter of the logo's height
    const left = M + 120 + x;
    const top = 330 + x;
    art.set({ left, top });
    p.objects.push(
      box(left - x, top - x, lw + 2 * x, lh + 2 * x, "rgba(0,0,0,0)", { stroke: primary, strokeWidth: 2, strokeDashArray: [10, 8] }),
      box(left - x, top - x, x, x, primary, { opacity: 0.18 }),
      text("x", { left: left - x, top: top - x + x / 2 - 14, width: x, size: 22, weight: 600, color: primary, align: "center" }),
      art,
      text("Keep clear space around the logo of at least x, a quarter of its height, on every side. Nothing else (text, edges, other marks) comes inside it.",
        { left: 1160, top: 360, width: 640, size: 26, lineHeight: 1.4 }),
    );
    pages.push(p);
  }

  // 7 minimum size
  {
    const p = page("02 — Logo", "Minimum size");
    const sizes = [["Digital", "120 px wide", 360], ["Print", "30 mm wide", 220], ["Smallest", "[Set your own]", 120]];
    let left = M;
    for (const [name, value, width] of sizes) {
      const art = await picture(logo, left, 420 - width * 0.25, width, width * 0.5);
      p.objects.push(
        art,
        rule(left, 640, left + width, 640, INK, 2),
        text(name, { left, top: 670, width: 320, size: 24, weight: 600 }),
        text(value, { left, top: 708, width: 320, size: 22, color: MUTE }),
      );
      left += width + 220;
    }
    p.objects.push(text("Below these sizes the logo stops reading clearly. For smaller places, use the symbol alone if the brand has one.",
      { left: M, top: 820, width: 1100, size: 22, color: MUTE, lineHeight: 1.4 }));
    pages.push(p);
  }

  // 8 on backgrounds
  {
    const p = page("02 — Logo", "Logo on backgrounds");
    const count = hasBrandColor ? 4 : 3;
    const cw = (W - 2 * M - 30 * (count - 1)) / count;
    const grounds = [["#FFFFFF", logo, "White"], [PAPER, logo, "Paper"], ...(hasBrandColor ? [[primary, onPrimary, "Brand color"]] : []), [INK, white, "Dark"]];
    for (const [i, [ground, art, name]] of grounds.entries()) {
      const left = M + i * (cw + 30);
      // light grounds get an edge, so they read on the paper page
      const light = !isDark(ground);
      p.objects.push(
        box(left, 300, cw, 480, ground, { stroke: light ? LINE : null, strokeWidth: light ? 2 : 0 }),
        await picture(art, left + 40, 420, cw - 80, 240),
        text(name, { left, top: 806, width: cw, size: 22, weight: 600 }),
      );
    }
    pages.push(p);
  }

  // 9 misuse
  {
    const p = page("02 — Logo", "Logo misuse");
    const cw = (W - 2 * M - 60) / 3;
    const ch = 250;
    const wrong = await twoTone(logo, "#00B8F0", "#FFE14D");
    const cases = [
      ["Don't stretch or squash it", async (l, t) => {
        const o = await picture(logo, l + 60, t + 50, cw - 120, ch - 100);
        o.set({ scaleX: o.scaleX * 1.5, left: l + (cw - o.width * o.scaleX * 1.5) / 2 });
        return [o];
      }],
      ["Don't rotate it", async (l, t) => [await picture(logo, l + 60, t + 40, cw - 120, ch - 80, { angle: -18 })]],
      ["Don't change its colors", async (l, t) => [await picture(wrong, l + 60, t + 40, cw - 120, ch - 80)]],
      ["Don't add effects", async (l, t) => [await picture(logo, l + 60, t + 40, cw - 120, ch - 80, { shadow: new Shadow({ color: "rgba(0,0,0,0.55)", blur: 24, offsetX: 10, offsetY: 12 }) })]],
      ["Don't place it on busy grounds", async (l, t) => [
        ...Array.from({ length: 9 }, (_, k) => box(l + k * (cw / 9), t, cw / 18, ch, k % 2 ? primary : (palette[1] ?? "#999999"), { opacity: 0.55 })),
        await picture(logo, l + 60, t + 40, cw - 120, ch - 80),
      ]],
      ["Don't crop or cover it", async (l, t) => [await picture(logo, l + 60, t + 40, cw - 120, ch - 80), box(l + cw / 2, t, cw / 2, ch, "#FFFFFF")]],
    ];
    for (const [i, [label, draw]] of cases.entries()) {
      const left = M + (i % 3) * (cw + 30);
      const top = 290 + Math.floor(i / 3) * (ch + 110);
      p.objects.push(box(left, top, cw, ch, "#FFFFFF", { stroke: LINE, strokeWidth: 2 }), ...(await draw(left, top)));
      p.objects.push(
        rule(left + cw - 52, top + 20, left + cw - 20, top + 52, RED, 4),
        rule(left + cw - 20, top + 20, left + cw - 52, top + 52, RED, 4),
        text(label, { left, top: top + ch + 16, width: cw, size: 20, weight: 600 }),
      );
    }
    pages.push(p);
  }

  // 10 palette
  {
    const p = page("03 — Color", "Color palette");
    const all = [...palette.map((c, i) => [c, i === 0 ? "Primary" : `Secondary ${i}`]), ...neutrals.map((c) => [c, c === INK ? "Ink" : "Paper"])];
    const cw = (W - 2 * M - 30 * (all.length - 1)) / all.length;
    all.forEach(([hex, name], i) => {
      const left = M + i * (cw + 30);
      const [r, g, b] = rgbOf(hex);
      const [c, m, y, k] = cmykOf(hex);
      p.objects.push(
        box(left, 300, cw, 420, hex, { stroke: hex.toUpperCase() === PAPER.toUpperCase() ? LINE : null, strokeWidth: hex.toUpperCase() === PAPER.toUpperCase() ? 2 : 0 }),
        text(name, { left: left + 24, top: 650, width: cw - 48, size: 22, weight: 600, color: isDark(hex) ? "#FFFFFF" : INK }),
        text(`HEX  ${hex.toUpperCase()}\nRGB  ${r} ${g} ${b}\nCMYK  ${c} ${m} ${y} ${k}`, { left, top: 748, width: cw, size: 20, lineHeight: 1.5, color: INK }),
      );
    });
    pages.push(p);
  }

  // 11 proportions
  {
    const p = page("03 — Color", "Color in balance");
    const shares = [[PAPER, 60, "Paper · 60%"], [primary, 30, "Primary · 30%"], [palette[1] ?? INK, 10, "Accent · 10%"]];
    let left = M;
    const full = W - 2 * M;
    shares.forEach(([hex, share, label]) => {
      const width = (full * share) / 100;
      p.objects.push(
        box(left, 330, width, 320, hex, { stroke: hex === PAPER ? LINE : null, strokeWidth: hex === PAPER ? 2 : 0 }),
        text(label, { left, top: 676, width: Math.max(width, 240), size: 22, weight: 600 }),
      );
      left += width;
    });
    p.objects.push(text("Let the quiet ground carry most of a layout, the primary color give it its character, and the accent point to what matters, such as a button or a price.",
      { left: M, top: 780, width: 1100, size: 22, color: MUTE, lineHeight: 1.4 }));
    pages.push(p);
  }

  // 12 typeface
  {
    const p = page("04 — Typography", "Typeface");
    p.objects.push(
      text("Aa", { left: M, top: 270, width: 600, size: 360, weight: 700, font: fontA, lineHeight: 1 }),
      text(fontA, { left: 820, top: 320, width: 980, size: 56, weight: 700, font: fontA }),
      text("Primary typeface · headlines and the brand's voice", { left: 820, top: 404, width: 980, size: 22, color: MUTE }),
      text("ABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789 !?&@%", { left: 820, top: 480, width: 980, size: 34, font: fontA, lineHeight: 1.45 }),
      text(fontB === fontA ? `${fontB} also sets the text, in its regular weight.` : `${fontB} · secondary typeface for longer text`,
        { left: 820, top: 720, width: 980, size: 26, font: fontB }),
    );
    pages.push(p);
  }

  // 13 hierarchy
  {
    const p = page("04 — Typography", "Type hierarchy");
    const rows = [
      ["Headline", `${fontA} · Bold · 72 / 80`, "Big ideas in few words", 72, 700, fontA],
      ["Subhead", `${fontA} · Medium · 40 / 52`, "A line that leads the reader in", 40, 500, fontA],
      ["Body", `${fontB} · Regular · 22 / 34`, "Body text is set for comfortable reading, in short paragraphs with generous spacing, so every message stays clear and easy to follow.", 22, 400, fontB],
      ["Caption", `${fontB} · Regular · 16 / 24`, "Captions and small notes", 16, 400, fontB],
    ];
    let top = 300;
    for (const [name, spec, sample, size, weight, font] of rows) {
      p.objects.push(
        text(name, { left: M, top: top + 6, width: 300, size: 20, weight: 600, color: MUTE }),
        text(spec, { left: M, top: top + 36, width: 360, size: 16, color: MUTE }),
        text(sample, { left: 560, top, width: 1240, size, weight, font, lineHeight: 1.25 }),
        rule(M, top + Math.max(96, size * 1.6), W - M, top + Math.max(96, size * 1.6)),
      );
      top += Math.max(96, size * 1.6) + 40;
    }
    pages.push(p);
  }

  // 14-16 mockups
  for (const m of MOCKUPS) {
    onStep(`Putting the logo on the ${m.title.toLowerCase()}`);
    let made;
    try {
      made = await mockupWith(logo, m, { name: brand, font: fontB });
    } catch {
      continue; // a mockup that can't be reached is left out
    }
    const p = page("05 — In use", m.title);
    const art = await picture(made.shot, M, 270, W - 2 * M, 680);
    // a mockup like any other: Edit in Studio, double-click
    art.kdMockup = made.kdMockup;
    if (m.premium) art.kdPremium = true;
    p.objects.push(art);
    pages.push(p);
  }

  // closing
  n += 1;
  pages.push({
    ground: INK,
    objects: [
      await picture(white, M, 300, 700, 300),
      text("Questions about the brand?", { left: M, top: 700, width: 1100, size: 44, weight: 700, color: "#FFFFFF" }),
      text("[Name · role]\n[email@brand.com]\n[brand.com]", { left: M, top: 780, width: 1100, size: 26, color: "#D9D5CC", lineHeight: 1.5 }),
    ],
  });

  // each page as Create keeps it: drawn once on a canvas, saved as JSON
  onStep("Finishing");
  const out = [];
  for (const { objects, ground } of pages) {
    const c = new StaticCanvas(undefined, { width: W, height: H, renderOnAddRemove: false });
    c.backgroundColor = ground;
    objects.forEach((o) => c.add(o));
    out.push(c.toObject(["kdPremium", "kdMockup"]));
    c.dispose();
  }
  return out;
}
