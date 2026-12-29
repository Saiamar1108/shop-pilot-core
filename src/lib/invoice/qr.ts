import { encode } from "uqr";

// Drawn here rather than by a website, so a payment works without internet and
// nobody else learns the shop's UPI ID or what it sells.
export function qrModules(text: string) {
  const { data, size } = encode(text, { ecc: "M", border: 0 });
  return { size, dark: (x: number, y: number) => data[y][x] };
}

/** One SVG path for the whole code, in a size × size box. */
export function qrPath(text: string) {
  const { size, dark } = qrModules(text);
  let path = "";
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!dark(x, y)) continue;
      const start = x;
      while (x + 1 < size && dark(x + 1, y)) x += 1;
      path += `M${start} ${y}h${x - start + 1}v1h-${x - start + 1}z`;
    }
  }
  return { size, path };
}
