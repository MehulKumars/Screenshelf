type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const write = (c: Rgb) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return write([f(0), f(8), f(4)]);
}

/** The colour people would name if asked. Most screens are mostly white or black, so a small area of real colour wins over a large plain one. */
export function tintOf(grid: string): string {
  const cells = (grid.match(/.{6}/g) ?? []).map(parse);
  if (!cells.length) return "#3a3a3c";
  const bins = Array.from({ length: 12 }, () => ({ weight: 0, sum: [0, 0, 0] as Rgb }));
  const plain: Rgb = [0, 0, 0];
  for (const c of cells) {
    const chroma = (Math.max(...c) - Math.min(...c)) / 255;
    c.forEach((v, i) => (plain[i]! += v / cells.length));
    if (chroma < 0.12) continue;
    const bin = bins[Math.floor(toHsl(c)[0] / 30) % 12]!;
    bin.weight += chroma;
    c.forEach((v, i) => (bin.sum[i]! += v * chroma));
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (best.weight / cells.length < 0.012) return write(plain);
  return write(best.sum.map((v) => v / best.weight) as Rgb);
}

/** The same hue at a chosen lightness, calm enough to put text on. */
export function shade(tint: string, lightness: number, maxSaturation = 0.5): string {
  const [h, s] = toHsl(parse(tint.slice(1)));
  return fromHsl(h, Math.min(s, maxSaturation), lightness);
}
