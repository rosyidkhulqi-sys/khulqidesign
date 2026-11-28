// Small picture helpers shared by the Mockup Studio and the brand guideline.

// an off-screen canvas of whole pixels
export const makeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

// a picture from a URL that canvases may read back (CORS)
export const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error("A picture couldn't be loaded."));
  img.src = src;
});
