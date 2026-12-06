/* PNG 序列 → GIF（纯 JS，不依赖 ffmpeg）
 * 用法：node tools/dev/frames-to-gif.js <framesDir> <out.gif> [scale] [fps] [colors]
 *   scale：整数放大倍数（默认 1；2 = 最近邻 2 倍，便于在 README 里看清侧栏文字）
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');

const dir = process.argv[2] || 'D:\\tmp\\gifframes';
const out = process.argv[3] || 'docs/preview.gif';
const scale = Math.max(1, Number(process.argv[4] || 1));
const fps = Math.max(1, Number(process.argv[5] || 8));
const colors = Number(process.argv[6] || 192);

const files = fs
  .readdirSync(dir)
  .filter((f) => /^f_\d+\.png$/i.test(f))
  .sort();

if (!files.length) {
  console.log('no frames');
  process.exit(1);
}

// 最近邻放大：游戏画面是矢量绘制的干净色块，放大不发糊
function upscale(png, k) {
  if (k === 1) return png;
  const w = png.width * k;
  const h = png.height * k;
  const dst = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    const sy = (y / k) | 0;
    for (let x = 0; x < w; x++) {
      const sx = (x / k) | 0;
      const si = (sy * png.width + sx) << 2;
      const di = (y * w + x) << 2;
      dst.data[di] = png.data[si];
      dst.data[di + 1] = png.data[si + 1];
      dst.data[di + 2] = png.data[si + 2];
      dst.data[di + 3] = 255;
    }
  }
  return dst;
}

const gif = GIFEncoder();
const delay = Math.round(1000 / fps);

files.forEach((f, idx) => {
  const src = PNG.sync.read(fs.readFileSync(path.join(dir, f)));
  const png = upscale(src, scale);
  const rgba = new Uint8Array(png.data); // 已是 RGBA
  const palette = quantize(rgba, colors);
  const index = applyPalette(rgba, palette);
  gif.writeFrame(index, png.width, png.height, { palette, delay, repeat: 0 });
  if (idx % 20 === 0) console.log(`frame ${idx}/${files.length}`);
});

gif.finish();
const bytes = gif.bytes();
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, bytes);
console.log(`wrote ${out}  ${(bytes.length / 1024 / 1024).toFixed(2)} MB  ${files.length} frames @ ${fps}fps scale=${scale}`);