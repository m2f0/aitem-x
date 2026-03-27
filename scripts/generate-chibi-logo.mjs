#!/usr/bin/env node

/**
 * Generate a chibi-style logo for the 4AITEAM-X chibi theme.
 * Uses SVG → PNG conversion via sharp.
 */

import sharp from "sharp";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const svg = `
<svg width="400" height="120" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="chibiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#ff8fa3;stop-opacity:1" />
      <stop offset="50%" style="stop-color:#b388cc;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#87ceeb;stop-opacity:1" />
    </linearGradient>
    <filter id="glow">
      <feGaussianBlur stdDeviation="2" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  <rect width="400" height="120" fill="transparent"/>
  <text x="200" y="72" text-anchor="middle" dominant-baseline="central"
        font-family="'Arial Black', 'Arial', sans-serif" font-size="56" font-weight="900"
        fill="url(#chibiGrad)" filter="url(#glow)"
        stroke="#fff" stroke-width="1" stroke-opacity="0.3">
    4AITEAM-X
  </text>
  <text x="200" y="105" text-anchor="middle" dominant-baseline="central"
        font-family="'Arial', sans-serif" font-size="14" fill="#b388cc" opacity="0.8">
    ✿ chibi edition ✿
  </text>
</svg>
`;

async function main() {
  const outPath = join(ROOT, "public", "images", "logos", "chibi.png");
  await sharp(Buffer.from(svg))
    .png()
    .toFile(outPath);
  console.log(`✓ Chibi logo saved to ${outPath}`);
}

main().catch(console.error);
