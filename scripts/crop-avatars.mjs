#!/usr/bin/env node

/**
 * Crop individual agent avatars from spritesheet images.
 *
 * Usage: node scripts/crop-avatars.mjs
 *
 * The script reads the source spritesheets and crops each character
 * into an individual PNG file. Grid positions are estimated from the
 * image layout — adjust the CROPS config below if characters are
 * misaligned.
 *
 * After cropping, review the output and rename any mismatched files.
 */

import sharp from "sharp";
import { mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const IMG_DIR = join(ROOT, "public", "images");

const OUTPUT_SIZE = 128;

/**
 * Chibi spritesheet: Time_humanos1.png (1536x1024)
 *
 * Layout from the image:
 * Row 0 (top, ~y:0-310): 4 characters with role labels (DEV, RESEARCH, DESIGN, ANALYST)
 *   → These are: dev (Amelia), architect (Winston), ux-designer (Sally), analyst (Mary)
 * Row 1 (middle, ~y:310-650): 5 characters
 *   → Mary, Winston, Amelia, John, Sally
 * Row 2 (bottom, ~y:650-1024): 5 characters
 *   → Cloud Dragonborn (game-architect), Samus Shepard (game-designer),
 *     Link Freeman (game-dev), Max (game-scrum-master), Murat (tea)
 *
 * NOTE: Top row duplicates some middle-row agents with different art.
 * We use top-row art for: dev, architect, ux-designer, analyst
 * and middle-row for: pm, sm (mapped from John → pm)
 * Bottom row: game team + tea
 */
const CHIBI_CROPS = [
  // Top row: 4 chars, each ~384px wide
  { x: 0, y: 10, w: 384, h: 300, agent: "dev" },
  { x: 384, y: 10, w: 384, h: 300, agent: "architect" },
  { x: 768, y: 10, w: 384, h: 300, agent: "ux-designer" },
  { x: 1152, y: 10, w: 384, h: 300, agent: "analyst" },

  // Middle row: 5 chars, each ~307px wide
  { x: 0, y: 320, w: 307, h: 330, agent: "sm" },
  { x: 307, y: 320, w: 307, h: 330, agent: "tech-writer" },
  { x: 614, y: 320, w: 307, h: 330, agent: "bmad-master" },
  { x: 921, y: 320, w: 307, h: 330, agent: "pm" },
  { x: 1228, y: 320, w: 308, h: 330, agent: "bmad-builder" },

  // Bottom row: 5 chars, each ~307px wide
  { x: 0, y: 670, w: 307, h: 354, agent: "game-architect" },
  { x: 307, y: 670, w: 307, h: 354, agent: "game-designer" },
  { x: 614, y: 670, w: 307, h: 354, agent: "game-dev" },
  { x: 921, y: 670, w: 307, h: 354, agent: "game-scrum-master" },
  { x: 1228, y: 670, w: 308, h: 354, agent: "tea" },
];

/**
 * Hybrid spritesheet: Time_humano_robos2.png (1536x1024)
 *
 * Layout: 3 rows of 6 characters (~256px each)
 * Row 0: Mary, Winston, Amelia, John, Bob, Paige
 * Row 1: Cloud Dragonborn, Samus Shepard, Link Freeman, Max, ?, Sally
 * Row 2: BMad Master, BMad Builder, ?, ?, ?, Murat
 */
const HYBRID_CROPS = [
  // Top row: 6 chars, each ~256px wide
  { x: 0, y: 0, w: 256, h: 340, agent: "analyst" },
  { x: 256, y: 0, w: 256, h: 340, agent: "architect" },
  { x: 512, y: 0, w: 256, h: 340, agent: "dev" },
  { x: 768, y: 0, w: 256, h: 340, agent: "pm" },
  { x: 1024, y: 0, w: 256, h: 340, agent: "sm" },
  { x: 1280, y: 0, w: 256, h: 340, agent: "tech-writer" },

  // Middle row: 6 chars
  { x: 0, y: 340, w: 256, h: 340, agent: "game-architect" },
  { x: 256, y: 340, w: 256, h: 340, agent: "game-designer" },
  { x: 512, y: 340, w: 256, h: 340, agent: "game-dev" },
  { x: 768, y: 340, w: 256, h: 340, agent: "game-scrum-master" },
  { x: 1024, y: 340, w: 256, h: 340, agent: "ux-designer" },
  { x: 1280, y: 340, w: 256, h: 340, agent: "tea" },

  // Bottom row: 6 chars
  { x: 0, y: 680, w: 256, h: 344, agent: "bmad-master" },
  { x: 256, y: 680, w: 256, h: 344, agent: "bmad-builder" },
];

async function cropSheet(sourcePath, crops, outputDir) {
  if (!existsSync(sourcePath)) {
    console.error(`  ✗ Source not found: ${sourcePath}`);
    return;
  }

  mkdirSync(outputDir, { recursive: true });
  const img = sharp(sourcePath);
  const meta = await img.metadata();
  console.log(`  Source: ${meta.width}x${meta.height}`);

  for (const crop of crops) {
    const left = Math.max(0, Math.min(crop.x, meta.width - 1));
    const top = Math.max(0, Math.min(crop.y, meta.height - 1));
    const width = Math.min(crop.w, meta.width - left);
    const height = Math.min(crop.h, meta.height - top);

    const outPath = join(outputDir, `${crop.agent}.png`);

    try {
      await sharp(sourcePath)
        .extract({ left, top, width, height })
        .resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toFile(outPath);
      console.log(`  ✓ ${crop.agent} (${left},${top} ${width}x${height})`);
    } catch (err) {
      console.error(`  ✗ ${crop.agent}: ${err.message}`);
    }
  }
}

async function main() {
  console.log("\n🎨 Cropping Chibi avatars...");
  await cropSheet(
    join(IMG_DIR, "Time_humanos1.png"),
    CHIBI_CROPS,
    join(IMG_DIR, "agents", "chibi"),
  );

  console.log("\n⚡ Cropping Hybrid avatars...");
  await cropSheet(
    join(IMG_DIR, "Time_humano_robos2.png"),
    HYBRID_CROPS,
    join(IMG_DIR, "agents", "hybrid"),
  );

  console.log("\n✅ Done! Review output in public/images/agents/");
  console.log("   Adjust crop coordinates in this script if characters are misaligned.\n");
}

main().catch(console.error);
