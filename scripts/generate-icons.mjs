import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // no filter
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Rounded square background
      const radius = 0.22;
      const cx = Math.max(radius, Math.min(1 - radius, nx));
      const cy = Math.max(radius, Math.min(1 - radius, ny));
      const distCorner = Math.hypot(nx - cx, ny - cy);

      if (distCorner > radius + 0.015) {
        setPixel(x, y, 0, 0, 0, 0);
        continue;
      }

      // Background charcoal -> deep violet gradient
      const bgR = Math.round(14 + nx * 16);
      const bgG = Math.round(14 + ny * 12);
      const bgB = Math.round(24 + (nx + ny) * 18);

      // Shield silhouette in center
      const sx = Math.abs(nx - 0.5) / 0.31;
      let insideShield = false;
      if (ny >= 0.16 && ny <= 0.86 && sx <= 1) {
        if (ny <= 0.54) {
          insideShield = sx <= 1 - 0.08 * (1 - (ny - 0.16) / 0.38);
        } else {
          const t = (ny - 0.54) / 0.32;
          insideShield = sx <= Math.max(0, 1 - t * t * 0.96);
        }
      }

      if (insideShield) {
        // Purple -> Indigo -> Blue gradient for shield
        const grad = (nx * 0.55 + ny * 0.45);
        let r = Math.round(139 * (1 - grad) + 59 * grad);
        let g = Math.round(92 * (1 - grad) + 130 * grad);
        let b = Math.round(246 * (1 - grad) + 246 * grad);

        // Keyhole cutout in center of shield
        const dx = nx - 0.5;
        const dy = ny - 0.44;
        const inKeyHead = Math.hypot(dx, dy) < 0.085;
        const inKeyStem = Math.abs(dx) < 0.036 && ny >= 0.46 && ny <= 0.65;
        if (inKeyHead || inKeyStem) {
          r = 12;
          g = 12;
          b = 22;
        }
        setPixel(x, y, r, g, b, 255);
      } else {
        // Subtle glowing border on outer edge of rounded square
        const onBorder = distCorner > radius - 0.028;
        if (onBorder) {
          setPixel(x, y, 124, 92, 240, 230);
        } else {
          setPixel(x, y, bgR, bgG, bgB, 255);
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 32, 48, 128]) {
  const png = renderIcon(size);
  fs.writeFileSync(path.join(outDir, `icon${size}.png`), png);
}

console.log('Generated PNG icons in public/icons (16, 32, 48, 128).');
