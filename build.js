/* Packs everything into one file that opens with a double click:
   node build.js -> latent.html */
const fs = require('fs'), read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const css = read('style.css').replace(/url\((assets\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(__dirname + '/' + f).toString('base64')})`);
const html = read('index.html').replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '</style>').replace(/<script src="([^"]+)"><\/script>/g, (_, f) => '<script>\n' + read(f) + '</script>');
fs.writeFileSync(__dirname + '/latent.html', html);
console.log('latent.html', (html.length / 1024).toFixed(0) + ' KB');
