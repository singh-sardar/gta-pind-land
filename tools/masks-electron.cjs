// Electron side of tools/masks.mjs: paints the masks in a hidden page with the game's own code and writes the raw planes to argv[2].
const { app, BrowserWindow, protocol, net } = require('electron');
const path = require('node:path'), fs = require('node:fs');
const { pathToFileURL } = require('node:url');
protocol.registerSchemesAsPrivileged([{ scheme: 'masks', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const root = path.join(__dirname, '..'), out = process.argv.at(-1);
app.setPath('userData', path.join(app.getPath('temp'), 'pind-masks-profile'));
app.dock?.hide();
app.whenReady().then(async () => {
  protocol.handle('masks', req => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/') return new Response('<!doctype html><meta charset="utf-8">', { headers: { 'content-type': 'text/html' } });
    const f = path.normalize(path.join(root, p));
    return f.startsWith(path.join(root, 'src') + path.sep) ? net.fetch(pathToFileURL(f).toString()) : new Response(null, { status: 403 });
  });
  const win = new BrowserWindow({ show: false });
  await win.loadURL('masks://tool/');
  const bytes = await win.webContents.executeJavaScript(`import('/src/masks.js').then(({ paintMasks, MASKS_KEY, PLANES, RES }) => {
    const d = paintMasks().map(g => g.getImageData(0, 0, RES, RES).data), n = RES * RES, o = new Uint8Array(4 + PLANES.length * n);
    new DataView(o.buffer).setUint32(0, MASKS_KEY, true);
    for (let i = 0; i < n; i++) { if (d[0][i * 4 + 3] !== 255 || d[1][i * 4 + 3] !== 255 || d[1][i * 4 + 2]) throw new Error('masks: alpha or B.b not as the file format assumes'); PLANES.forEach(([m, ch], p) => { o[4 + p * n + i] = d[m][i * 4 + ch]; }); }
    return new Response(new Blob([o]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();   // typed arrays don't survive executeJavaScript: send gzip as base64
  }).then(z => { let s = ''; const u = new Uint8Array(z); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); })`);
  fs.writeFileSync(out, require('node:zlib').gunzipSync(Buffer.from(bytes, 'base64')));
  fs.rmSync(app.getPath('userData'), { recursive: true, force: true });
  app.quit();
}).catch(e => { console.error(e); app.exit(1); });
