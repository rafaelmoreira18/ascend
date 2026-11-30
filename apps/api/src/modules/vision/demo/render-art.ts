import fs from 'node:fs';
import path from 'node:path';
import { renderDemoArt } from './demo-art';

/**
 * Regenerates the pictures of the demo vision board from the scenes in `demo-art.ts`:
 *
 *   cd apps/api && npx ts-node -T src/modules/vision/demo/render-art.ts
 *
 * Run it after changing a scene and commit the files it writes.
 */
const folder = path.join(__dirname, 'art');
fs.mkdirSync(folder, { recursive: true });
for (const art of renderDemoArt()) {
  const file = path.join(folder, `${art.key}.jpg`);
  fs.writeFileSync(file, art.body);
  console.log(
    `${path.relative(process.cwd(), file)}  ${art.width}x${art.height}  ${Math.round(art.body.length / 1024)} KB`,
  );
}
