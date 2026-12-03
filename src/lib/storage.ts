/**
 * Upload storage, served via /api/uploads/[name] (members only).
 *
 * Default: the Upload table in Postgres — works on Vercel, which has no writable disk.
 * Set UPLOADS_DIR to keep files on local disk instead (self-hosted / the Windows demo).
 * At scale, move to S3/R2 behind the same two functions.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { ImageInput } from "./ai/analyzer";
import { db } from "./db";

const DIR = process.env.UPLOADS_DIR || "";
const ALLOWED: Record<string, ImageInput["mediaType"]> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/webp": "image/webp",
  "image/gif": "image/gif",
};
const MAX_BYTES = 6 * 1024 * 1024;

export async function saveUpload(file: File | null): Promise<{ name: string; image: ImageInput } | null> {
  if (!file || file.size === 0) return null;
  const mediaType = ALLOWED[file.type];
  if (!mediaType) throw new Error("Screenshot must be a PNG, JPEG, WebP or GIF image");
  if (file.size > MAX_BYTES) throw new Error("Screenshot must be under 6 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = mediaType.split("/")[1];
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  if (DIR) {
    await mkdir(DIR, { recursive: true });
    await writeFile(path.join(DIR, name), buf);
  } else {
    await db.upload.create({ data: { name, type: mediaType, data: buf } });
  }
  return { name, image: { base64: buf.toString("base64"), mediaType } };
}

export async function readUpload(name: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^[\w.-]+$/.test(name)) return null;
  const row = await db.upload.findUnique({ where: { name } });
  if (row) return { data: Buffer.from(row.data), type: row.type };
  try {
    const data = await readFile(path.join(DIR || path.join(process.cwd(), "uploads"), name));
    const ext = name.split(".").pop();
    return { data, type: `image/${ext === "jpg" ? "jpeg" : ext}` };
  } catch {
    return null;
  }
}
