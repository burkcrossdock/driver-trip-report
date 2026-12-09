export async function compressImage(file: File): Promise<{ base64: string; bytes: number }> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("Choose a photo.");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Couldn't read that photo. If it keeps failing, set the camera to Most Compatible.");
  }
  try {
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn't read that photo.");
    context.drawImage(bitmap, 0, 0, width, height);
    let quality = 0.72;
    let blob: Blob | null = null;
    for (; quality >= 0.4; quality -= 0.08) {
      blob = await new Promise((resolve) => canvas.toBlob((next) => resolve(next), "image/jpeg", quality));
      if (blob && blob.size <= 320_000) break;
    }
    if (!blob) throw new Error("Couldn't read that photo.");
    if (blob.size > 500_000) throw new Error("That photo is too big. Move closer and try again.");
    const base64 = await blobToBase64(blob);
    return { base64, bytes: blob.size };
  } finally {
    bitmap.close();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Couldn't read that photo."));
    reader.readAsDataURL(blob);
  });
}
