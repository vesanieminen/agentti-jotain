// node tools/standalone.cjs [output.html]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.argv[2] || path.join(root, '..', 'vaista.html'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const files = dir => fs.readdirSync(path.join(root, dir))
  .filter(name => !name.startsWith('.')).sort().map(name => dir + '/' + name);
const mime = {
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg'
};
function dataURI(file) {
  const type = mime[path.extname(file)];
  if (!type) throw new Error('Unknown asset type: ' + file);
  return 'data:' + type + ';base64,' + fs.readFileSync(path.join(root, file), 'base64');
}
const escapeScript = text => text.replace(/<\/script/gi, '<\\/script');
const licenses = files('licenses').map(file => file + '\n\n' + read(file)).join('\n\n');

// Inline fonts in their CSS rules. Image and audio loaders look up the other
// data URIs by their original relative paths through window.assetURL.
const embedded = Object.fromEntries(files('assets')
  .filter(file => !/\/(?:icon-|apple-touch-icon)/.test(file) && !mime[path.extname(file)]?.startsWith('font/'))
  .map(file => [file, dataURI(file)]));
const html = read('index.html')
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace(/<link rel="icon" href="([^"]+)">/, (_, file) =>
    '<link rel="icon" href="' + dataURI(file) + '">')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => {
    const css = read(file).replace(/url\(['"]?(assets\/[^'")]+)['"]?\)/g,
      (_, name) => 'url("' + dataURI(name) + '")');
    return '<style>\n' + css + '\n</style>';
  })
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) =>
    '<script>\n' + escapeScript(read(file)) + '\n</script>')
  .replace('<body>', () => '<body>\n  <script>window.embedded=' +
    JSON.stringify(embedded).replace(/</g, '\\u003c') + ';</script>')
  .replace('</body>', () => '  <script id="licenses" type="text/plain">\n' +
    escapeScript(licenses) + '\n  </script>\n</body>');

fs.mkdirSync(path.dirname(output), {recursive: true});
fs.writeFileSync(output, html);
console.log(output + ' (' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB)');
