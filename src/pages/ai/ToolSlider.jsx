// A slider in one box with a picture of each end, as Illustrator's Simplify
// widget: click an end to jump there, Auto (or a double-click) goes back to
// the start value. Neutral, as Create's sliders: the red stays for actions.
// a node: a small square on a curve, as Illustrator draws anchor points
const node = (x, y) => <rect key={`${x}-${y}`} x={x - 1.6} y={y - 1.6} width="3.2" height="3.2" fill="currentColor" stroke="none" />;

const ICON = {
  // Smooth: an angular line, a wave
  angular: <path d="M3 15l5-6 4 6 4-6 5 6" />,
  wave: <path d="M3 13c3-7 6-7 9 0s6 7 9 0" />,
  autoSmooth: <><path d="M3 15c2.5-6 5-6 7.5 0s4 4 5.5 1" /><path d="M19 4v5M16.5 6.5h5" /></>,
  // Simplify: a curve with many points, with few
  manyPoints: <><path d="M3 16c3-9 15-9 18 0" />{[[3, 16], [6, 11], [9, 8.6], [12, 8], [15, 8.6], [18, 11], [21, 16]].map(([x, y]) => node(x, y))}</>,
  fewPoints: <><path d="M3 16c3-9 15-9 18 0" />{[[3, 16], [21, 16]].map(([x, y]) => node(x, y))}</>,
  autoPoints: <><path d="M3 17c2-6 10-6 12 0" />{[[3, 17], [15, 17]].map(([x, y]) => node(x, y))}<path d="M19 4v5M16.5 6.5h5" /></>,
  arch: <path d="M3 16c4-9 14-9 18 0" />,
  bowl: <path d="M3 8c4 9 14 9 18 0" />,
  flat: <path d="M3 12h18" />,
};

const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON[name]}
  </svg>
);

/**
 * label: the row's name; start / end / auto: { icon, title, value } (auto
 * optional): the ends and the reset, each a button with its icon.
 */
function ToolSlider({ label, min, max, value, onChange, start, end, auto }) {
  const button = (b) => (
    <button type="button" className={`ts-end ${value === b.value ? "on" : ""}`} title={b.title} aria-label={b.title}
            onClick={() => onChange(b.value)}>
      <Icon name={b.icon} />
    </button>
  );
  return (
    <div className="ts-row">
      <span className="rc-label">{label}</span>
      <div className="ts-box" role="group" aria-label={label}>
        {button(start)}
        <input type="range" min={min} max={max} value={value} aria-label={label}
               onChange={(e) => onChange(Number(e.target.value))}
               onDoubleClick={() => auto && onChange(auto.value)} />
        {button(end)}
        {auto && <span className="ts-split" />}
        {auto && button(auto)}
      </div>
    </div>
  );
}

export default ToolSlider;
