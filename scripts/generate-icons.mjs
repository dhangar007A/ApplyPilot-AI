// Generates crisp rounded-square brand icons for ApplyPilot (16, 32, 48, 128 px)
// Zero external dependencies: encodes RGBA bitmaps directly to PNG using Node zlib.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'icon');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function sdRoundedBox(px, py, bx, by, r) {
  const dx = Math.abs(px) - bx + r;
  const dy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function drawIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 supersampling for crisp anti-aliased edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (x + (sx + 0.5) / samples) / size; // 0..1
          const v = (y + (sy + 0.5) / samples) / size; // 0..1
          const box = sdRoundedBox(u - 0.5, v - 0.5, 0.46, 0.46, 0.19);
          if (box <= 0) {
            // Smooth indigo -> violet -> sky gradient
            const t = Math.min(1, Math.max(0, u * 0.55 + v * 0.55));
            let r = 67 + (124 - 67) * t;
            let g = 56 + (58 - 56) * t;
            let b = 202 + (237 - 202) * t;

            // Subtle inner glow top-left
            const glow = Math.max(0, 1 - Math.hypot(u - 0.25, v - 0.2) * 1.45) * 0.22;
            r = Math.min(255, r + (147 - r) * glow);
            g = Math.min(255, g + (197 - g) * glow);
            b = Math.min(255, b + (253 - b) * glow);

            // Paper-plane pilot glyph (pointing upper-right)
            const inWing1 = pointInTriangle(u, v, 0.22, 0.50, 0.78, 0.24, 0.49, 0.57);
            const inWing2 = pointInTriangle(u, v, 0.49, 0.57, 0.78, 0.24, 0.56, 0.78);
            const inSpark =
              Math.abs(u - 0.29) * 1.0 + Math.abs(v - 0.29) * 1.0 < 0.055 ||
              (Math.abs(u - 0.29) < 0.012 && Math.abs(v - 0.29) < 0.078) ||
              (Math.abs(v - 0.29) < 0.012 && Math.abs(u - 0.29) < 0.078);

            if (inWing1) {
              r = 255; g = 255; b = 255;
            } else if (inWing2) {
              r = 219; g = 234; b = 254;
            } else if (inSpark) {
              r = 253; g = 224; b = 71;
            }

            rAcc += r; gAcc += g; bAcc += b; aAcc += 255;
          }
        }
      }
      const n = samples * samples;
      const idx = (y * size + x) * 4;
      if (aAcc > 0) {
        const w = aAcc / 255;
        buf[idx] = Math.round(rAcc / w);
        buf[idx + 1] = Math.round(gAcc / w);
        buf[idx + 2] = Math.round(bAcc / w);
        buf[idx + 3] = Math.round(aAcc / n);
      }
    }
  }
  const png = encodePng(size, size, buf);
  fs.writeFileSync(path.join(outDir, `${size}.png`), png);
}

[16, 32, 48, 128].forEach(drawIcon);
console.log('Generated ApplyPilot icons:', [16, 32, 48, 128].map((s) => `${s}.png`).join(', '));
