import {
  LISTING_IMAGE_MAX_EDGE,
  LISTING_IMAGE_QUALITY,
  LISTING_THUMB_MAX_EDGE,
  fitWithinMaxEdge,
} from "@/lib/marketplaceListingForm";

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler a foto."));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Não foi possível comprimir a foto."));
          return;
        }
        resolve(blob);
      },
      type,
      quality,
    );
  });
}

async function renderResized(
  image: HTMLImageElement,
  maxEdge: number,
  type: string,
  quality: number,
) {
  const size = fitWithinMaxEdge(image.naturalWidth, image.naturalHeight, maxEdge);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível preparar a foto.");
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvasToBlob(canvas, type, quality);
}

export async function compressListingImage(file: File) {
  const image = await loadImage(file);
  const supportsWebp = document
    .createElement("canvas")
    .toDataURL("image/webp")
    .startsWith("data:image/webp");
  const type = supportsWebp ? "image/webp" : "image/jpeg";
  const ext = supportsWebp ? "webp" : "jpg";
  const fullBlob = await renderResized(image, LISTING_IMAGE_MAX_EDGE, type, LISTING_IMAGE_QUALITY);
  const thumbBlob = await renderResized(image, LISTING_THUMB_MAX_EDGE, type, LISTING_IMAGE_QUALITY);
  return {
    full: new File([fullBlob], `foto.${ext}`, { type }),
    thumb: new File([thumbBlob], `foto_thumb.${ext}`, { type }),
    ext: ext as "webp" | "jpg",
  };
}
