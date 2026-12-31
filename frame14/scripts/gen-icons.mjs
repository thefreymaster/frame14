// The app's `any` icons (0.194.1): RealFaviconGenerator's 512 px picture with
// its corners cut away, for Windows and whatever else draws an installed app's
// icon as it is. Run it again (node scripts/gen-icons.mjs) after replacing
// RealFaviconGenerator's set; it writes none of that set's own files.
import sharp from "sharp";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// The app icon's corner as a share of its side: index.html's .splash-tile and
// lib/launchImage's LOGO.radius. tests/server/app-icon.test.js holds the files
// to index.html.
const RADIUS = 0.225;

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const source = join(publicDir, "web-app-manifest-512x512.png");
const sizes = [192, 512];

await Promise.all(
  sizes.map(async (size) => {
    const r = RADIUS * size;
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`,
    );
    // Resized first, then cut, so each size's edge is smoothed at its own size.
    const resized = await sharp(source).resize(size, size).ensureAlpha().png().toBuffer();
    await sharp(resized)
      .composite([{ input: mask, blend: "dest-in" }])
      .png({ compressionLevel: 9 })
      .toFile(join(publicDir, `web-app-icon-${size}x${size}.png`));
  }),
);

console.log("Icons generated:", sizes.map((s) => `web-app-icon-${s}x${s}.png`).join(", "));
