// SVG string -> PNG download. Phones limit the canvas area, so the scale adapts.
const MAX_AREA = 16_000_000, MAX_SIDE = 8192;

export async function savePng({ svg, width, height }, filename) {
  const scale = Math.min(3, Math.sqrt(MAX_AREA / (width * height)), MAX_SIDE / width, MAX_SIDE / height);
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("canvas.toBlob returned nothing");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return scale >= 1;
}
