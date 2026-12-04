// Animate an icon: pick an icon from the library and a motion preset, and
// watch it play. Presets are plain CSS, so this works without AI or a server.
// Anyone can try it; exporting asks for an account. Every export is built here
// in the browser (lib/animateExport.js, lib/animateLottie.js).
import { useEffect, useMemo, useRef, useState } from "react";
import "./AnimateIcon.css";
import { canRecolor, fileSlug, iconColors, loadIconSvg, recolor } from "../../lib/iconEditor";
import { fetchIconCatalog } from "../../lib/catalog";
import { buildAnimatedSvg, buildGif, buildMp4 } from "../../lib/animateExport";
import { saveBlob } from "../../lib/downloads";
import { askLogin } from "../../lib/authGate";
import { keepAnimate, takeAnimate } from "../../lib/aiKeep";
import { EASINGS, PAUSES, motionStyles, wholeIcon } from "../../lib/animateMotion";
import { PremiumPrompt, PremiumTag } from "../../components/IconControls";
import EmbedCode from "./EmbedCode";
import { fetchMembership } from "../../lib/billing";

const presets = [
  ["bounce", "Bounce"],
  ["pop", "Pop"],
  ["spin", "Spin"],
  ["shake", "Shake"],
  ["pulse", "Pulse"],
  ["float", "Float"],
  ["swing", "Swing"],
  // the icon's parts appear one after another; best for flat icons
  ["build", "Build"],
  // the outline is traced like a pen drawing, then the color fills in
  ["draw", "Draw"],
];

// Draw suits one-color line and solid icons; on flat and gradient icons the
// traced edges of many colored parts look messy, so it isn't offered there
const canDraw = (icon) => ["outline", "glyph", "hand-drawn"].includes(icon?.style);

const DRAWABLE ="path, circle, rect, ellipse, line, polyline, polygon";

const speeds = [
  [0.5, "0.5×"],
  [1, "1×"],
  [2, "2×"],
];

// seconds for one play at 1×
const BASE = 1.2;

// the background choices: none (see-through), white, dark, or the visitor's own
const BACKGROUNDS = [
  [null, "Transparent"],
  ["#ffffff", "White"],
  ["#0a0b0d", "Dark"],
];

const STYLE_ORDER = ["outline", "glyph", "flat", "gradient", "hand-drawn"];
const STYLE_LABELS = { outline: "Outline", glyph: "Glyph", flat: "Flat", gradient: "Gradient", "hand-drawn": "Hand-drawn" };

// formats only Premium members can export; GIF and MP4 stay free
const PREMIUM_EXPORTS = ["svg", "json"];

// which panel sections are open, remembered on this device
const SECTIONS_KEY = "kd-animate-sections";
const SECTIONS_OPEN = { icon: true, look: false, motion: true, timing: false };

function readSections() {
  try {
    return { ...SECTIONS_OPEN, ...JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? "{}") };
  } catch {
    return SECTIONS_OPEN;
  }
}

// One part of the panel that folds away; closed, its header still says
// what's chosen inside (summary), so nothing is hidden from view entirely.
function Section({ id, title, summary, open, onToggle, children }) {
  return (
    <section className={`animate-section ${open ? "open" : ""}`}>
      <button
        type="button"
        className="animate-section-head"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        aria-controls={`animate-${id}`}
      >
        <span className="animate-section-title">{title}</span>
        {!open && <span className="animate-section-summary">{summary}</span>}
        <svg className="animate-section-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && <div className="animate-section-body" id={`animate-${id}`}>{children}</div>}
    </section>
  );
}

function AnimateIcon({ initialIcon = null, user = null, setPage }) {
  // back from logging in to export: what the visitor had chosen
  const [kept] = useState(takeAnimate);
  const opening = initialIcon ?? kept?.icon ?? null;
  const [list, setList] = useState(() => opening ? [opening] : []);
  const [icon, setIcon] = useState(opening);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(null);
  const [preset, setPreset] = useState(kept?.preset ?? "bounce");
  // the motion under the pointer plays as a preview; the choice stays preset
  const [hover, setHover] = useState(null);
  const motion = hover ?? preset;
  const [speed, setSpeed] = useState(kept?.speed ?? 1);
  const [loop, setLoop] = useState(kept?.loop ?? true);
  // how the motion eases, and how long it rests between loops
  const [easing, setEasing] = useState(kept?.easing ?? "smooth");
  const [pause, setPause] = useState(kept?.pause ?? 0);
  const [sections, setSections] = useState(readSections);
  const toggleSection = (id) =>
    setSections((open) => {
      const next = { ...open, [id]: !open[id] };
      try {
        localStorage.setItem(SECTIONS_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  const [color, setColor] = useState(kept?.color ?? "#000000");
  const [background, setBackground] = useState(kept?.background ?? null);
  // changing the key restarts the animation (Replay)
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [svg, setSvg] = useState(null);
  const [membership, setMembership] = useState(null);
  // the "this export is Premium" note is open
  const [upsell, setUpsell] = useState(false);
  const stage = useRef(null);
  // the export being made: { kind, progress }, or null
  const [making, setMaking] = useState(null);
  const [exportError, setExportError] = useState(null);
  // after an SVG or Lottie export: the code to put it on a website
  const [embed, setEmbed] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchIconCatalog()
      .then(({ icons: uploaded }) => {
        if (!alive) return;
        const nextList = opening && !uploaded.some((item) => item.image === opening.image)
          ? [opening, ...uploaded]
          : uploaded;
        setList(nextList);
        setIcon((current) => nextList.find((item) => item.image === current?.image) ?? nextList[0] ?? null);
        setCatalogError(null);
      })
      .catch((error) => alive && setCatalogError(error.message || "Icons could not be loaded."))
      .finally(() => alive && setCatalogLoading(false));
    return () => { alive = false; };
  }, [opening]);

  // the icon's SVG, cleaned, so its parts can move one by one
  useEffect(() => {
    if (!icon?.image) return;
    let alive = true;
    loadIconSvg(icon.image)
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [icon?.image]);

  const duration = BASE / speed;
  // the pause only exists between loops
  const rest = loop ? pause : 0;

  // one-color icons (outline, glyph) take the chosen color; flat and gradient
  // icons keep their own colors
  const recolorable = canRecolor(icon?.style);
  // The icon is painted "currentColor" once, and the color itself is a CSS
  // property on the <svg>, so changing it is instant: nothing is rebuilt and
  // the motion keeps playing. Shapes without a fill of their own draw black,
  // so a wrapping group gives them the color too.
  const paint = (c) => (svg && recolorable ? { ...svg, inner: `<g fill="${c}">${recolor(svg.inner, c)}</g>` } : svg);
  const art = useMemo(() => paint("currentColor"), [svg, recolorable]); // eslint-disable-line react-hooks/exhaustive-deps

  // the list, one style at a time (the open icon's style first) and searched
  // by name, keywords and category
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState(null);
  // every style shows, even before it has icons, plus any other style found
  const styleTabs = STYLE_ORDER.concat(
    [...new Set(list.map((i) => i.style))].filter((s) => s && !STYLE_ORDER.includes(s)),
  );
  const activeStyle = styleTabs.includes(style) ? style : (icon?.style && styleTabs.includes(icon.style) ? icon.style : styleTabs[0]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter((i) => {
    if (activeStyle && i.style !== activeStyle) return false;
    if (!words.length) return true;
    const text = [i.name, i.category, ...(i.keywords ?? [])].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });

  // Build: each part waits a little longer than the one before. Illustrator
  // often wraps a whole icon in one <g>, so step inside single wrappers to
  // reach the shapes the icon is made of.
  // Draw: every shape gets a dashed stroke as long as its outline, and the
  // dash slides away (a pen tracing it). Our outline icons are exported as
  // filled shapes, so shapes without a stroke borrow their fill color for the
  // trace, which fades once the fill is in. The stage remounts on every
  // change (key={run}), so the markup starts clean each time.
  useEffect(() => {
    const svgEl = stage.current?.querySelector("svg");
    if (!svgEl || motion !== "draw") return;
    const vb = svgEl.viewBox.baseVal;
    const width = Math.max(vb?.width || 512, vb?.height || 512) / 160;
    const shapes = [...svgEl.querySelectorAll(DRAWABLE)].filter((el) => !el.closest("defs, clipPath, mask"));
    const step = (duration * 0.4) / Math.max(1, shapes.length);
    shapes.forEach((el, i) => {
      let len;
      try {
        len = el.getTotalLength();
      } catch {
        return;
      }
      if (!len) return;
      const cs = getComputedStyle(el);
      if (cs.stroke === "none") {
        // a recolorable icon traces in currentColor, so a new color shows at once
        el.style.stroke = cs.fill === "none" || recolorable ? "currentColor" : cs.fill;
        el.style.strokeWidth = width;
        el.classList.add("kd-trace");
      }
      el.classList.add("kd-draw");
      el.style.strokeDasharray = len;
      el.style.strokeDashoffset = len;
      el.style.animationDelay = `${i * step}s`;
    });
  }, [svg, motion, duration, run, recolorable]);

  useEffect(() => {
    let root = stage.current?.querySelector("svg");
    if (!root) return;
    while (root.children.length === 1 && root.firstElementChild.tagName.toLowerCase() === "g") {
      root = root.firstElementChild;
    }
    const parts = [...root.children].filter((el) => !/^(defs|lineargradient|radialgradient|style)$/i.test(el.tagName));
    const step = (duration * 0.6) / Math.max(1, parts.length);
    parts.forEach((part, i) => {
      part.classList.toggle("kd-part", motion === "build");
      part.style.animationDelay = motion === "build" ? `${i * step}s` : "";
    });
  }, [svg, motion, duration, run]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchMembership(user.id).then((m) => alive && setMembership(m));
    return () => {
      alive = false;
    };
  }, [user]);

  const exportAs = async (kind) => {
    if (!icon) return;
    if (!user) {
      keepAnimate({ icon, preset, speed, loop, color, background, easing, pause });
      askLogin("download");
      return;
    }
    if (PREMIUM_EXPORTS.includes(kind) && !membership?.canUsePremium) {
      setUpsell(true);
      return;
    }
    const iconEl = stage.current?.querySelector("svg.animate-icon");
    if (!iconEl || making) return;
    const options = { preset, duration, loop, easing, pause: rest, background };
    const name = `${fileSlug(icon.name)}-${preset}`;
    setExportError(null);

    if (kind === "svg") {
      const file = buildAnimatedSvg(iconEl, options);
      saveBlob(new Blob([file], { type: "image/svg+xml" }), `${name}.svg`);
      setEmbed({ kind: "svg", file: `${name}.svg`, label: `${icon.name} icon`, loop });
      return;
    }

    if (kind === "json") {
      try {
        // the converter loads only when someone asks for a Lottie file
        const { buildLottie } = await import("../../lib/animateLottie");
        const file = buildLottie(paint(color), { preset, duration, name: icon.name, easing, pause: rest });
        saveBlob(new Blob([file], { type: "application/json" }), `${name}.json`);
        setEmbed({ kind: "json", file: `${name}.json`, label: `${icon.name} icon`, loop });
      } catch (e) {
        setExportError(e.message || "This export didn't work. Try again.");
      }
      return;
    }

    setMaking({ kind, progress: 0 });
    try {
      const build = kind === "gif" ? buildGif : buildMp4;
      const blob = await build(iconEl, options, (progress) => setMaking({ kind, progress }));
      saveBlob(blob, `${name}.${kind}`);
    } catch (e) {
      setExportError(e.message || "This export didn't work. Try again.");
    } finally {
      setMaking(null);
    }
  };

  const exportLabel = (kind, label) =>
    making?.kind === kind ? `${Math.round(making.progress * 100)}%` : label;

  const pick = (setter) => (value) => {
    setter(value);
    setPlaying(true);
    setRun((r) => r + 1);
  };

  return (
    <div className="animate">
      {/* a square artboard on a dotted workspace, as in Lottie and motion editors */}
      <div className="animate-workspace">
        <div
          // a new key restarts the motion: on Replay, a change, or a hover preview
          key={`${run}-${motion}`}
          ref={stage}
          className={`animate-stage is-${motion} ${loop ? "loop" : "once"}${playing || hover ? "" : " paused"}`}
          style={{ "--dur": `${duration}s`, ...(background ? { background } : {}) }}
          aria-label={icon ? `${icon.name} icon, ${motion} animation` : "Icon animation preview"}
          role="img"
        >
          {/* the motion itself, from the same source as every export */}
          <style>
            {motionStyles(motion, {
              duration,
              loop,
              easing,
              pause: rest,
              name: "kd-live",
              sel: {
                icon: ".animate-stage .animate-icon",
                part: ".animate-stage .kd-part",
                draw: ".animate-stage .kd-draw",
                trace: ".animate-stage .kd-trace",
              },
              d: (percent) => `${percent}%`,
            })}
          </style>
          {art ? (
            // our own icon files, cleaned by loadIconSvg (no scripts or handlers)
            <svg
              className="animate-icon"
              viewBox={art.viewBox}
              style={recolorable ? { color } : undefined}
              dangerouslySetInnerHTML={{ __html: art.inner }}
            />
          ) : icon ? (
            <img className="animate-icon" src={icon.image} alt="" />
          ) : <span className="animate-empty">{catalogLoading ? "Loading icons…" : "No published icons yet."}</span>}
        </div>
        <div className="animate-bar">
          <button
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause" : "Play"}
            title={playing ? "Pause" : "Play"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5l11 7-11 7z" />}
            </svg>
          </button>
          <button
            onClick={() => {
              setPlaying(true);
              setRun((r) => r + 1);
            }}
            aria-label="Replay"
            title="Replay"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4" />
            </svg>
          </button>
          <span className="animate-bar-info">
            512 × 512 · {duration.toFixed(1)} s{rest ? ` + ${rest} s pause` : ""} · {loop ? "Loop" : "Once"}
          </span>
        </div>
      </div>

      <div className="animate-panel">
        <Section id="icon" title="Icon" summary={icon?.name ?? "None"} open={sections.icon} onToggle={toggleSection}>
        {/* a small search and the icon styles, so the list stays short */}
        <div className="animate-search">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search icons"
            aria-label="Search icons"
          />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear search" title="Clear">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          )}
        </div>
        {list.length > 0 && (
          <div className="animate-styles" role="tablist" aria-label="Icon style">
            {styleTabs.map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={activeStyle === s}
                className={activeStyle === s ? "active" : ""}
                onClick={() => setStyle(s)}
              >
                {STYLE_LABELS[s] ?? s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        )}
        <div className="animate-icons">
          {shown.length === 0 && !catalogLoading && (
            <p className="animate-none">
              {words.length
                ? `No ${STYLE_LABELS[activeStyle] ?? activeStyle} icons match “${query}”.`
                : `No ${STYLE_LABELS[activeStyle] ?? activeStyle} icons yet.`}
            </p>
          )}
          {shown.map((i) => (
            <button
              key={i.image}
              className={i.image === icon?.image ? "active" : ""}
              onClick={() => {
                // Draw isn't offered for flat and gradient icons
                if (preset === "draw" && !canDraw(i)) setPreset("bounce");
                pick(setIcon)(i);
              }}
              title={i.name}
              aria-label={i.name}
              aria-pressed={i.image === icon?.image}
            >
              <img src={i.image} alt="" />
            </button>
          ))}
        </div>
        {catalogError && <p className="animate-error" role="alert">{catalogError}</p>}
        </Section>

        <Section
          id="look"
          title="Look"
          summary={
            <>
              {recolorable && <i className="animate-dot" style={{ background: color }} />}
              <i className={`animate-dot ${background ? "" : "is-none"}`} style={background ? { background } : undefined} />
            </>
          }
          open={sections.look}
          onToggle={toggleSection}
        >
        {/* color and background: one row of dots each, as easy as a swatch */}
        {recolorable && (
          <div className="animate-swatches" role="radiogroup" aria-label="Icon color">
            <p className="animate-label">Color</p>
            <div>
              {iconColors.map((c) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  title={c}
                  className={color === c ? "active" : ""}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                />
              ))}
              <label
                className={`animate-own ${iconColors.includes(color) ? "" : "active"}`}
                title="Your own color"
                style={iconColors.includes(color) ? undefined : { background: color }}
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="Your own color"
                />
              </label>
            </div>
          </div>
        )}

        <div className="animate-swatches" role="radiogroup" aria-label="Background">
          <p className="animate-label">Background</p>
          <div>
            {BACKGROUNDS.map(([c, label]) => (
              <button
                key={label}
                role="radio"
                aria-checked={background === c}
                aria-label={label}
                title={label}
                className={`${background === c ? "active" : ""}${c ? "" : " is-none"}`}
                style={c ? { background: c } : undefined}
                onClick={() => setBackground(c)}
              />
            ))}
            <label
              className={`animate-own ${background && !BACKGROUNDS.some(([c]) => c === background) ? "active" : ""}`}
              title="Your own background color"
              style={background && !BACKGROUNDS.some(([c]) => c === background) ? { background } : undefined}
            >
              <input
                type="color"
                value={background ?? "#ffffff"}
                onChange={(e) => setBackground(e.target.value)}
                aria-label="Your own background color"
              />
            </label>
          </div>
        </div>

        </Section>

        <Section
          id="motion"
          title="Motion"
          summary={`${presets.find(([id]) => id === preset)?.[1]} · ${speeds.find(([v]) => v === speed)?.[1]} · ${loop ? "Loop" : "Once"}`}
          open={sections.motion}
          onToggle={toggleSection}
        >
        <div className="animate-chips">
          {presets.filter(([id]) => id !== "draw" || canDraw(icon)).map(([id, label]) => (
            <button
              key={id}
              className={preset === id ? "active" : ""}
              onClick={() => {
                setHover(null);
                pick(setPreset)(id);
              }}
              // point at a motion to see it, without choosing it
              onMouseEnter={() => setHover(id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(id)}
              onBlur={() => setHover(null)}
              aria-pressed={preset === id}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="animate-label">Speed</p>
        <div className="animate-chips">
          {speeds.map(([value, label]) => (
            <button
              key={value}
              className={speed === value ? "active" : ""}
              onClick={() => pick(setSpeed)(value)}
              aria-pressed={speed === value}
            >
              {label}
            </button>
          ))}
          <label className="animate-loop">
            <input type="checkbox" checked={loop} onChange={(e) => pick(setLoop)(e.target.checked)} />
            Loop
          </label>
        </div>

        </Section>

        <Section
          id="timing"
          title="Timing"
          summary={`${wholeIcon(motion) ? `${EASINGS.find(([id]) => id === easing)?.[1]} · ` : ""}${rest ? `${rest} s pause` : "No pause"}`}
          open={sections.timing}
          onToggle={toggleSection}
        >
        {/* Build and Draw keep their own curves */}
        {wholeIcon(motion) && (
          <>
            <p className="animate-label">Easing</p>
            <div className="animate-chips">
              {EASINGS.map(([id, label]) => (
                <button
                  key={id}
                  className={easing === id ? "active" : ""}
                  onClick={() => pick(setEasing)(id)}
                  aria-pressed={easing === id}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        <p className="animate-label">Pause between loops</p>
        <div className="animate-chips">
          {PAUSES.map((value) => (
            <button
              key={value}
              className={pause === value ? "active" : ""}
              onClick={() => pick(setPause)(value)}
              aria-pressed={pause === value}
              disabled={!loop}
              title={loop ? undefined : "Turn on Loop to pause between plays"}
            >
              {value ? `${value} s` : "None"}
            </button>
          ))}
        </div>

        </Section>

        <p className="animate-label animate-export-label">Export</p>
        <div className="animate-export">
          <button className="is-ready is-primary" onClick={() => exportAs("gif")} disabled={!svg || Boolean(making)}>
            {exportLabel("gif", "GIF")}
          </button>
          <button className="is-ready" onClick={() => exportAs("mp4")} disabled={!svg || Boolean(making)}>
            {exportLabel("mp4", "MP4")}
          </button>
          <button className="is-ready" onClick={() => exportAs("svg")} disabled={!svg || Boolean(making)}>
            Animated SVG<PremiumTag />
          </button>
          <button className="is-ready" onClick={() => exportAs("json")} disabled={!svg || Boolean(making)}>
            Lottie JSON<PremiumTag />
          </button>
        </div>
        {exportError && <p className="animate-error" role="alert">{exportError}</p>}
        {embed && <EmbedCode key={`${embed.kind}-${embed.file}`} embed={embed} onClose={() => setEmbed(null)} />}
        {upsell && (
          <PremiumPrompt
            signedIn
            title="Animated SVG and Lottie are Premium"
            text="GIF and MP4 stay free. Go Premium to export animated SVG and Lottie files for websites and apps."
            onAuth={(page) => setPage?.(page)}
            onDismiss={() => setUpsell(false)}
          />
        )}
        {!background && (
          <p className="animate-note">
            GIF and MP4 can't be transparent, so they get a white background.
          </p>
        )}
      </div>
    </div>
  );
}

export default AnimateIcon;
