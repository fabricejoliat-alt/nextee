// Rasterize at print resolution. Portraits use the same centered crop as profile avatars.
export async function reportImage(source: string | null | undefined, kind: "logo" | "portrait") {
  if (!source) return undefined;
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(8000), credentials: "omit" });
    if (!response.ok) return undefined;
    const url = URL.createObjectURL(await response.blob());
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      const scale = 480 / Math.max(image.width, image.height);
      canvas.width = kind === "portrait" ? 256 : Math.max(1, Math.round(image.width * scale));
      canvas.height = kind === "portrait" ? 256 : Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      if (kind === "portrait") {
        const side = Math.min(image.width, image.height);
        ctx.beginPath();
        ctx.arc(128, 128, 128, 0, 2 * Math.PI);
        ctx.clip();
        ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
      } else {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const rgba = pixels.data;
        const [red, green, blue, alpha] = rgba;
        const opaqueBackground = alpha > 245 && [canvas.width - 1, canvas.width * (canvas.height - 1), canvas.width * canvas.height - 1].every(index =>
          rgba[index * 4 + 3] > 245 && Math.abs(rgba[index * 4] - red) + Math.abs(rgba[index * 4 + 1] - green) + Math.abs(rgba[index * 4 + 2] - blue) < 45);
        for (let i = 0; i < rgba.length; i += 4) {
          if (opaqueBackground) {
            const distance = Math.max(Math.abs(rgba[i] - red), Math.abs(rgba[i + 1] - green), Math.abs(rgba[i + 2] - blue));
            rgba[i + 3] *= Math.min(1, distance / 100);
          }
          rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
        }
        ctx.putImageData(pixels, 0, 0);
      }
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
}
