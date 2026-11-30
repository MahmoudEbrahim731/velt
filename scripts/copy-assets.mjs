import fs from 'node:fs';
import path from 'node:path';

const ASSETS = ['floating.html', 'hud.html', 'ocrOverlay.html', 'colorPickerOverlay.html'];
const destDir = path.resolve(process.cwd(), 'dist-main', 'main');
fs.mkdirSync(destDir, { recursive: true });

for (const file of ASSETS) {
  const src = path.resolve(process.cwd(), 'main', file);
  const dest = path.join(destDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
}
