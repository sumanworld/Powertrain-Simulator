'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

// Ensure dist directory exists
fs.mkdirSync(dist, { recursive: true });

// 1. Build standalone single-file HTML
const originalHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let standaloneHtml = originalHtml.replace(
  /<link rel="stylesheet" href="([^"]+)">/g,
  (_, p) => '<style>\n' + fs.readFileSync(path.join(root, p), 'utf8') + '\n</style>'
);
standaloneHtml = standaloneHtml.replace(
  /<script defer src="([^"]+)"><\/script>/g,
  (_, p) => '<script>\n' + fs.readFileSync(path.join(root, p), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>'
);
standaloneHtml = standaloneHtml.replace(
  'Download page HTML (keep JS/CSS folders alongside)',
  'Download standalone HTML'
);
fs.writeFileSync(path.join(dist, 'index.html'), standaloneHtml);

// 2. Copy modular assets for full multi-file access and developer inspection
for (const dir of ['js', 'styles', 'vendor']) {
  const src = path.join(root, dir);
  const dest = path.join(dist, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true });
  }
}

// 3. Provide modular entrypoint as modular.html
fs.writeFileSync(path.join(dist, 'modular.html'), originalHtml);

console.log('Built dist/ successfully:');
console.log(' - dist/index.html (standalone single-file build: ' + (fs.statSync(path.join(dist, 'index.html')).size / 1024).toFixed(1) + ' KB)');
console.log(' - dist/modular.html (modular HTML referencing separate JS/CSS)');
console.log(' - dist/js, dist/styles, dist/vendor (modular static assets)');
