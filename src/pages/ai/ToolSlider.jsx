// A slider in one box with a picture of each end, as Illustrator's Simplify
// widget: click an end to jump there, Auto (or a double-click) goes back to
// the start value. Neutral, as Create's sliders: the red stays for actions.
const ICON = {
  jagged: <path d="M3 15l3-5 2 4 3-7 3 6 2-3 2 4 3-6" />,
  smooth: <path d="M3 15c3-9 6-9 8-3s5 6 10-4" />,
  auto: <><path d="M4 16c3-6 6-6 8-2s4 4 7-2" /><path d="M18 3v4M16 5h4" /></>,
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
