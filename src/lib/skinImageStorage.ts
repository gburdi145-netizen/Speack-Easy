const CUSTOM_SKIN_IMAGE_KEY = "wayfare_custom_skin_image_v1";
const MAX_IMAGE_DIMENSION = 1600;

export function loadCustomSkinImage(): string | null {
  try {
    const raw = localStorage.getItem(CUSTOM_SKIN_IMAGE_KEY);
    return raw && raw.startsWith("data:image/") ? raw : null;
  } catch {
    return null;
  }
}

export function saveCustomSkinImage(dataUrl: string): void {
  try {
    localStorage.setItem(CUSTOM_SKIN_IMAGE_KEY, dataUrl);
  } catch {
    throw new Error("Image is too large for browser storage. Try a smaller photo.");
  }
}

export function clearCustomSkinImage(): void {
  try {
    localStorage.removeItem(CUSTOM_SKIN_IMAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export async function processUploadedSkinImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read the selected image."));
    };
    reader.onerror = () => reject(new Error("Failed to read the selected image."));
    reader.readAsDataURL(file);
  });

  // Downscale oversized photos cleanly via canvas so they fit in localStorage & render fast
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => reject(new Error("Unsupported or corrupted image file."));
    img.src = rawDataUrl;
  });
}
