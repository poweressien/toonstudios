// Bundles src/ into one self-contained ToonStudio.html (works from file://, no server needed).
import { build } from 'esbuild';
import fs from 'node:fs';

const out = await build({
  entryPoints: ['src/main.js'],
  bundle: true, minify: true, format: 'iife', write: false, target: 'es2020',
  logLevel: 'warning',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync('src/style.css', 'utf8');
const html = fs.readFileSync('index.src.html', 'utf8').replace(/\r\n/g, '\n')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js)
  .replace('</body>\n</html>', () => fs.readFileSync('src/vint.html', 'utf8') + '</body>\n</html>');      // the ViNTstudios look and scene strip
if (!html.includes('<!--vint-->')) throw new Error('vint.html was not added: check the end of index.src.html');
fs.writeFileSync('ToonStudio.html', html);
console.log('ToonStudio.html', (html.length / 1024).toFixed(0) + ' KB');
