import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const output = resolve(import.meta.dirname, "../public/icons");
await mkdir(output, { recursive: true });

for (const size of [192, 512]) {
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" rx="${Math.round(size * 0.19)}" fill="#0f6b8f"/>
    <path d="M0 ${size * 0.76} C ${size * 0.22} ${size * 0.64}, ${size * 0.4} ${size * 0.83}, ${size} ${size * 0.55} L ${size} ${size} L 0 ${size} Z" fill="#0b536f" opacity="0.7"/>
    <circle cx="${size * 0.76}" cy="${size * 0.23}" r="${size * 0.05}" fill="#7dd2df"/>
    <text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="Arial, Helvetica, sans-serif" font-size="${size * 0.29}" font-weight="800" letter-spacing="-${size * 0.012}">107</text>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(resolve(output, `icon-${size}.png`));
}

console.log("Generated PWA icons.");
