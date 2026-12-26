// Bundles the 3D scenes and the parts of Three.js they use into one file: js/scenes3d.js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const outfile = fileURLToPath(new URL('../js/scenes3d.js', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('./scenes/index.js', import.meta.url))],
  outfile,
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'eof',
  banner: { js: '// Built from tools/scenes. Do not edit by hand: run "npm run build" in tools.' },
});
const data = readFileSync(outfile);
console.log(`scenes3d.js: ${(data.length / 1024).toFixed(0)} KB, ${(gzipSync(data, { level: 9 }).length / 1024).toFixed(0)} KB compressed`);
