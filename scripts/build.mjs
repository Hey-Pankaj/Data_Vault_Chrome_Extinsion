import { build } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

async function runBuild() {
  console.log('1/3 Building Popup & Dashboard UI...');
  await build({ configFile: 'vite.config.ts' });

  console.log('2/3 Building Manifest V3 Background Service Worker...');
  await build({ configFile: 'vite.background.config.ts' });

  console.log('3/3 Building Content Script...');
  await build({ configFile: 'vite.content.config.ts' });

  const requiredFiles = [
    'dist/manifest.json',
    'dist/popup.html',
    'dist/dashboard.html',
    'dist/background.js',
    'dist/content.js',
    'dist/icons/icon16.png',
    'dist/icons/icon32.png',
    'dist/icons/icon48.png',
    'dist/icons/icon128.png',
  ];

  for (const rel of requiredFiles) {
    const full = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Expected build artifact missing: ${rel}`);
    }
  }

  console.log('Build succeeded. Extension package ready in dist/.');
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});
