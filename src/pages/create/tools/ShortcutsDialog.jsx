// Every keyboard shortcut in Create, opened with ? (as in Figma and Gmail).
// The list follows createShortcuts.js; ⌘ on a Mac, Ctrl elsewhere.
import { useEffect } from "react";
import { MOD } from "../shared/platform";
import Icon from "../shared/CreateIcons";

const GROUPS = [
  ["Tools", [
    ["Select", ["V"]],
    ["Direct selection (edit points)", ["A"], ["double-click", "a path"]],
    ["Hand (move around)", ["H"], ["Space", "drag"]],
    ["Pencil", ["B"]],
    ["Pen", ["P"]],
    ["Rectangle", ["R"]],
    ["Ellipse", ["O"]],
    ["Line", ["L"]],
    ["Text", ["T"]],
    ["Back to Select", ["Esc"]],
  ]],
  ["Edit", [
    ["Undo", [MOD, "Z"]],
    ["Redo", [MOD, "Shift", "Z"]],
    ["Copy · Cut · Paste", [MOD, "C · X · V"]],
    ["Duplicate", [MOD, "D"]],
    ["Select all", [MOD, "A"]],
    ["Delete", ["Delete"]],
    ["Let go of the selection", ["Esc"]],
  ]],
  ["Arrange", [
    ["Bring forward · Send backward", [MOD, "] · ["]],
    ["Bring to front · Send to back", [MOD, "Shift", "] · ["]],
    ["Flip horizontal · vertical", ["Shift", "H · V"]],
    ["Nudge", ["←↑→↓"]],
    ["Nudge by 10", ["Shift", "←↑→↓"]],
  ]],
  ["View", [
    ["Zoom in · out", [MOD, "+ · −"]],
    ["Fit the page", [MOD, "0"]],
    ["This list", ["?"]],
  ]],
];

const Keys = ({ keys }) => keys.map((k, i) => <kbd key={i}>{k}</kbd>);

export default function ShortcutsDialog({ onClose }) {
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape" || e.key === "?") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  return (
    <div className="create-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="create-modal cs-shortcuts" role="dialog" aria-label="Keyboard shortcuts">
        <div className="ms-head">
          <h2>Keyboard shortcuts</h2>
          <button className="ms-close" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
        </div>
        <div className="cs-shortcut-groups">
          {GROUPS.map(([title, rows]) => (
            <section key={title}>
              <p className="cp-label">{title}</p>
              {rows.map(([label, keys, alt]) => (
                <div key={label} className="cs-shortcut">
                  <span>{label}</span>
                  <span className="cs-keys">
                    <Keys keys={keys} />
                    {alt && <><small>or</small><Keys keys={alt} /></>}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
