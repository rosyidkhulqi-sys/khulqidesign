// The element's colors; a photo's colors are its pixels, so it has none here.
// More holds the outline (its color and width), for text and shapes alike.
// Part of the right dock's properties panel; ed is the editor's state and
// actions, handed down by Create.
import CreateColors from "../shared/CreateColors";
import { FabricImage, Line } from "fabric";
import { colorObjectKey, leaves } from "../shared/colorTools";
import NumberInput from "../../../components/NumberInput";
import Icon from "../shared/CreateIcons";

// the first color an outline has, as #rrggbb for the color well
const strokeHex = (o) => (typeof o.stroke === "string" && /^#[0-9a-f]{6}$/i.test(o.stroke) ? o.stroke : "#000000");

// the outline of an element (every part of a group), as one width and color
function Outline({ active, render }) {
  const parts = leaves(active).filter((o) => !(o instanceof FabricImage));
  if (!parts.length) return null;
  const first = parts[0];
  const width = first.stroke && first.stroke !== "transparent" ? Math.round((first.strokeWidth || 0) * 10) / 10 : 0;
  const set = (props) => {
    parts.forEach((o) => {
      o.set(props);
      // a thick outline on text stays the same width when the text is scaled
      o.set({ strokeUniform: true, dirty: true });
    });
    active.set("dirty", true);
    active.setCoords();
    render();
  };
  return (
    <div className="pp-type pp-outline">
      <label title="Outline width (px); 0 for none">
        <Icon name="strokeWidth" size={16} />
        <NumberInput min="0" step="1" value={width} aria-label="Outline width"
                     onChange={(e) => {
                       const w = Math.max(0, Number(e.target.value) || 0);
                       set(w ? { strokeWidth: w, stroke: first.stroke && first.stroke !== "transparent" ? first.stroke : "#000000" } : { strokeWidth: 0, stroke: null });
                     }} />
      </label>
      <label className="pp-outline-color" title="Outline color">
        <input type="color" value={strokeHex(first)} aria-label="Outline color" disabled={!width}
               onChange={(e) => set({ stroke: e.target.value })} />
      </label>
    </div>
  );
}

export default function ColorSection({ ed }) {
  const { sectionClass, active, render, pickFromPage, openColorEditor } = ed;
  // a line's color is its outline already; a photo has none
  const outline = !(active instanceof FabricImage) && !(active instanceof Line);
  return (
    <>
      <div className={sectionClass("color")}>
      {/* a photo's colors are its pixels; its fill isn't one of them */}
      {!(active instanceof FabricImage) && <CreateColors
        key={colorObjectKey(active)}
        onPickFromPage={pickFromPage}
        object={active}
        onEdit={(color) => openColorEditor("object", color)}
        onChange={() => {
          active.set("dirty", true);
          render();
        }}
      />}
      {outline && (
        <details className="pp-more" open={Boolean(active.strokeWidth && active.stroke && active.stroke !== "transparent")}>
          <summary>More</summary>
          <p className="cp-label pp-sub">Outline</p>
          <Outline active={active} render={render} />
        </details>
      )}
      </div>
    </>
  );
}
