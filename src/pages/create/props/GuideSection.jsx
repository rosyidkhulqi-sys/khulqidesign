// The dock's Guideline section: a full brand guideline made from the logo
// (the selected element, or the open page), opened as a new design of 16:9
// slides that stay editable. Part of the right dock's properties panel; ed
// is the editor's state and actions, handed down by Create.
import Icon from "../CreateIcons";

const CONTENTS = [
  "Cover and contents",
  "About the brand",
  "Primary logo and its variations",
  "Clear space and minimum size",
  "Logo on backgrounds, and misuse",
  "Color palette with HEX, RGB and CMYK",
  "Color balance",
  "Typeface and type hierarchy",
  "The logo on mockups",
  "Contact",
];

export default function GuideSection({ ed }) {
  const { sectionClass, active, makeGuideline, guideBusy } = ed;
  const from = active && !active.kdMockup ? "the selected logo" : "this page's logo";
  return (
    <div className={sectionClass("guide")}>
      <p className="cp-label">Brand guideline</p>
      <p className="cp-hint">A complete brand book from {from}: its colors and fonts are read from it, and every slide stays editable.</p>
      <ul className="pp-guide-list">
        {CONTENTS.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <button type="button" className="pp-resize" onClick={makeGuideline} disabled={Boolean(guideBusy)}>
        <Icon name="dockGuide" size={14} /> {guideBusy ? `${guideBusy}…` : "Make brand guideline"}
      </button>
      <p className="cp-hint">It opens as a new design; this one stays as it is.</p>
    </div>
  );
}
