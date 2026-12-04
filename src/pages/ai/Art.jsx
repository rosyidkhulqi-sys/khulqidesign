// A picture in a tool's frame, shown as Create shows its page: an artboard
// with a soft shadow on the dark dotted workspace, exactly the picture's own
// shape (so a checkerboard for see-through results sits behind the picture
// only, not the whole frame). The frame is a size container; the picture's
// shape is read once it loads.
import { useState } from "react";

function Art({ src, alt, checker = false, style }) {
  const [ratio, setRatio] = useState(null);
  return (
    <img
      src={src}
      alt={alt}
      className={`it-art ${checker ? "is-checker" : ""}`}
      style={{ "--r": ratio ?? 1, visibility: ratio ? "visible" : "hidden", ...style }}
      onLoad={(e) => {
        const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
        setRatio(w && h ? w / h : 1);
      }}
    />
  );
}

export default Art;
