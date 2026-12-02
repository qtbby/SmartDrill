const MAX_SOURCE_SIZE = 5 * 1024 * 1024;
const MAX_OPTIMIZED_SIZE = 250 * 1024;
const MAX_IMAGE_DIMENSION = 512;
const QUALITY_LEVELS = [0.9, 0.82, 0.74, 0.66, 0.58];
const DATA_URL_PATTERN = /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/;
const MAX_DATA_URL_SIZE = 350_000;

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("The optimized logo could not be read."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(reader.error || new Error("The optimized logo could not be read."));
    reader.readAsDataURL(blob);
  });
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("This image could not be decoded by the browser."));
    };
    image.src = objectUrl;
  });
}

function canvasToWebp(canvas, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("The browser could not optimize this image."));
          return;
        }
        if (blob.type !== "image/webp") {
          reject(new Error("This browser does not support WebP image optimization."));
          return;
        }
        resolve(blob);
      }, "image/webp", quality);
    } catch (error) {
      reject(error);
    }
  });
}

export function isFirestoreLogoDataUrl(value) {
  return typeof value === "string" && value.length <= MAX_DATA_URL_SIZE && DATA_URL_PATTERN.test(value);
}

export async function optimizeLogoForFirestore(file) {
  if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_SOURCE_SIZE) {
    throw new Error("Choose a non-empty image no larger than 5 MB.");
  }

  const image = await loadImage(file);
  const originalWidth = image.naturalWidth;
  const originalHeight = image.naturalHeight;
  if (!originalWidth || !originalHeight) throw new Error("The selected image has invalid dimensions.");

  const baseScale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(originalWidth, originalHeight));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser could not prepare the image for saving.");

  for (let scale = 1; scale >= 0.25; scale *= 0.8) {
    canvas.width = Math.max(1, Math.round(originalWidth * baseScale * scale));
    canvas.height = Math.max(1, Math.round(originalHeight * baseScale * scale));
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of QUALITY_LEVELS) {
      const optimized = await canvasToWebp(canvas, quality);
      if (optimized.size <= MAX_OPTIMIZED_SIZE) {
        const dataUrl = await readAsDataUrl(optimized);
        if (isFirestoreLogoDataUrl(dataUrl)) return dataUrl;
      }
    }
  }

  throw new Error("This logo could not be reduced enough to fit Firestore's free-tier size limit.");
}
