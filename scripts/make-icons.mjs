// Generates simple PNG app icons (brand pink with a white shopping-bag glyph) without image libraries.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };

function icon(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  const s = size / 512;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const X = x / s, Y = y / s;
      // bag body (trapezoid) + handle (ring) in white
      const inBody = Y > 200 && Y < 400 && X > 150 - (Y - 200) * 0.05 && X < 362 + (Y - 200) * 0.05;
      const d = Math.hypot(X - 256, Y - 200);
      const inHandle = Y < 205 && d > 44 && d < 72;
      const white = inBody || inHandle;
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = white ? 255 : 0xe8; raw[o + 1] = white ? 255 : 0x45; raw[o + 2] = white ? 255 : 0x6b;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const n of [192, 512]) writeFileSync(`public/icon-${n}.png`, icon(n));
console.log("icons written");

// Windows .ico for the installer and shortcuts (PNG-in-ICO, supported since Windows Vista).
{
  const png = icon(256);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4); // reserved, type=icon, count=1
  header[6] = 0; header[7] = 0; // 256x256 encoded as 0
  header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12); // planes, bpp
  header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  writeFileSync("installer/piggyback.ico", Buffer.concat([header, png]));
  console.log("installer/piggyback.ico written");
}
