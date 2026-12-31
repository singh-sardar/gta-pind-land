const { app, BrowserWindow, Menu, net, protocol } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Schema proprio invece di file://, così fetch, moduli e salvataggi funzionano come nel browser.
protocol.registerSchemesAsPrivileged([{ scheme: 'pind', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const root = path.join(__dirname, '..', 'dist');

// After a GPU reset (Windows TDR, sleep) Chromium would block WebGPU/WebGL for this origin and the reloaded game could not draw.
app.disableDomainBlockingFor3DAPIs();
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.whenReady().then(() => {
  protocol.handle('pind', req => {
    const file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url).pathname)));
    if (file !== root && !file.startsWith(root + path.sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file === root || file === root + path.sep ? path.join(root, 'index.html') : file).toString()).catch(() => new Response(null, { status: 404 }));
  });
  // Solo le voci utili: niente scorciatoie che chiudono o ricaricano la partita con W o R premuti.
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }]) : null);
  const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#14170f', title: 'Gta Pind Land', autoHideMenuBar: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('pind://')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  win.loadURL('pind://game/');
});
app.on('window-all-closed', () => app.quit());
