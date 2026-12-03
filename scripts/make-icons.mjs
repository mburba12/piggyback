// App icons from the pig logo (public/logo-source.webp). Needs sharp (installed with Next.js).
//   node scripts/make-icons.mjs
import sharp from "sharp";

const src = "public/logo-source.webp";
const cream = { r: 0xfb, g: 0xf3, b: 0xe4, alpha: 1 };
const meta = await sharp(src).metadata();
// Square crop around the centre of the artwork.
const side = Math.min(meta.width, meta.height);
const square = sharp(src).extract({ left: Math.round((meta.width - side) / 2), top: Math.round((meta.height - side) / 2), width: side, height: side });
const buf = await square.png().toBuffer();
await sharp(buf).resize(512, 512).png().toFile("public/logo.png");
await sharp(buf).resize(160, 160).webp({ quality: 85 }).toFile("public/logo-160.webp");
for (const n of [192, 512]) await sharp(buf).resize(n, n).flatten({ background: cream }).png().toFile(`public/icon-${n}.png`);
// Maskable: logo at 80% on cream so Android's mask never cuts the pig.
const inner = Math.round(512 * 0.8);
await sharp({ create: { width: 512, height: 512, channels: 4, background: cream } })
  .composite([{ input: await sharp(buf).resize(inner, inner).png().toBuffer(), gravity: "center" }])
  .png().toFile("public/icon-maskable-512.png");
await sharp(buf).resize(180, 180).flatten({ background: cream }).png().toFile("public/apple-touch-icon.png");
await sharp(buf).resize(48, 48).png().toFile("src/app/icon.png");
console.log("icons written");
