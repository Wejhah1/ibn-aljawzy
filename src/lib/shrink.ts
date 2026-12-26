/** يصغّر الصورة في الجهاز قبل رفعها، فلا يثقل الموقع ولا ينتظر الزائر */
export async function shrink(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const im = await createImageBitmap(file, { imageOrientation: "from-image" });
  for (let max = 1600; ; max *= 0.8) {
    const k = Math.min(1, max / Math.max(im.width, im.height));
    const c = document.createElement("canvas");
    c.width = Math.round(im.width * k);
    c.height = Math.round(im.height * k);
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = "high";
    x.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.84));
    if (!blob) throw new Error("canvas");
    if (blob.size <= 600_000 || max < 700) return { blob, width: c.width, height: c.height };
  }
}
