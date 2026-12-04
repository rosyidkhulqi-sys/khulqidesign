// Traces a picture into an SVG off the main thread (imagetracerjs, public
// domain), so the page stays responsive on a big picture.
import ImageTracer from "imagetracerjs";

self.onmessage = ({ data: { id, imageData, options } }) => {
  try {
    self.postMessage({ id, svg: ImageTracer.imagedataToSVG(imageData, options) });
  } catch (e) {
    self.postMessage({ id, error: e.message || "The picture couldn't be traced." });
  }
};
