"use client";

import { useEffect } from "react";

/** Photos above this get re-encoded in the browser before upload (AI limit is 5 MB; uploads cap at 6 MB). */
const SHRINK_ABOVE_BYTES = 3 * 1024 * 1024;
const MAX_SIDE = 2400; // plenty for reading receipts and product labels
const QUALITY = 0.85;

async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size <= SHRINK_ABOVE_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (let q = QUALITY; q >= 0.5; q -= 0.15) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && (blob.size <= SHRINK_ABOVE_BYTES || q - 0.15 < 0.5)) {
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
    }
  }
  return file;
}

/**
 * Mounted once in the member layout: any image file input (screenshots, receipt photos) gets large
 * photos shrunk to a JPEG before the form is sent, so they fit the upload and AI limits.
 */
export function ShrinkImages() {
  useEffect(() => {
    async function onChange(e: Event) {
      const input = e.target as HTMLInputElement;
      if (input?.type !== "file" || !input.files?.length || input.dataset.shrunk === "1") return;
      const files = [...input.files];
      if (!files.some((f) => f.type.startsWith("image/") && f.size > SHRINK_ABOVE_BYTES)) return;
      try {
        const out = await Promise.all(files.map(shrink));
        const dt = new DataTransfer();
        out.forEach((f) => dt.items.add(f));
        input.dataset.shrunk = "1"; // our own change event below shouldn't loop
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } catch {
        // Older browsers: send the original; the server still checks size.
      } finally {
        delete input.dataset.shrunk;
      }
    }
    document.addEventListener("change", onChange, true);
    return () => document.removeEventListener("change", onChange, true);
  }, []);
  return null;
}
