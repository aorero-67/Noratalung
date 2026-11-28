const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '..');
const deployDir = path.resolve(process.argv[2] || path.join(srcDir, '..', 'nolatalung-deploy'));
if (srcDir === deployDir) throw new Error('Choose a separate deployment folder.');

const filesToDeploy = [
  'index.html',
  'smart-tourism.js',
  'smart-tourism.css',
  'style.css',
  'pixel-map.js',
  'data-enhancements.js',
  'destinations.js',
  'mobile-ux.js',
  'tourism-map.js',
  'travel-core.js',
  'travel-services.js',
  'travel-workspace.js',
  'district-boundaries.js',
  'robots.txt',
  'sitemap.xml',
  'editorial.css',
  'travel-design.css',
  'cinematic.css',
  'phatthalung-edit.css',
  'vibrant-theme.css',
  'font-vibrant-noto-thai.woff2',
  'font-vibrant-noto-latin.woff2',
  'font-vibrant-noto-latin-ext.woff2',
  'font-vibrant-noto-OFL.txt',
  'font-edit-display-thai-normal.woff2',
  'font-edit-display-latin-normal.woff2',
  'font-edit-accent-latin-normal.woff2',
  'font-edit-accent-latin-italic.woff2',
  'font-edit-display-OFL.txt',
  'font-edit-accent-OFL.txt',
  'cinematic-motion.js',
  'destination-media.js',
  'destination-image-data.js',
  'destination-image-manifest.json'
];

const media = fs.readdirSync(srcDir, { withFileTypes: true })
  .filter(file => file.isFile() && /\.(?:jpe?g|png|webp|avif|mp3)$/i.test(file.name))
  .map(file => file.name);

for (const file of filesToDeploy) {
  if (!fs.existsSync(path.join(srcDir, file))) throw new Error(`Missing required deployment file: ${file}`);
}
fs.mkdirSync(deployDir, { recursive: true });

for (const file of [...filesToDeploy, ...media]) {
  fs.copyFileSync(path.join(srcDir, file), path.join(deployDir, file));
}

console.log(`Prepared ${filesToDeploy.length + media.length} static files in ${deployDir}`);
