import { readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFile(path.join(root, relative), 'utf8');

const [template, css, vendor, catalog, scene, gif, app] = await Promise.all([
  read('src/template.html'),
  read('src/styles.css'),
  read('vendor/gifenc.browser.min.js'),
  read('src/catalog.js'),
  read('src/scene.js'),
  read('src/gif.js'),
  read('src/app.js'),
]);

const js = [
  '/* ===== bundled: gifenc v1.0.3 (MIT) ===== */',
  vendor,
  '/* ===== bundled: catloft studio ===== */',
  catalog,
  scene,
  gif,
  app,
].join('\n');

if (/<\/script/i.test(js)) throw new Error('Bundled JavaScript contains a closing script tag.');
if (!template.includes('/*__INLINE_CSS__*/') || !template.includes('/*__INLINE_JS__*/')) {
  throw new Error('Template markers are missing.');
}

const html = template
  .replace('/*__INLINE_CSS__*/', () => css)
  .replace('/*__INLINE_JS__*/', () => js);

await writeFile(path.join(root, 'index.html'), html, 'utf8');
const info = await stat(path.join(root, 'index.html'));
console.log(`Built index.html — ${(info.size / 1024).toFixed(1)} KB (single-file, zero runtime requests)`);
