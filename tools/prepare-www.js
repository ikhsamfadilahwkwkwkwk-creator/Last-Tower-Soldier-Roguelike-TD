/* Copies the web game into www/ (Capacitor webDir) */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
['index.html', 'manifest.webmanifest', 'sw.js'].forEach((f) => fs.existsSync(path.join(root, f)) && fs.copyFileSync(path.join(root, f), path.join(out, f)));
['src', 'assets'].forEach((d) => fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }));
console.log('www ready');
