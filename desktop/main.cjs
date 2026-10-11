// Desktop shell for The Ledger of Ostrel: serves the production build (dist/) in a window.
// The build is served from a privileged app:// protocol (ES modules don't load from file://).
// Run with `npm run desktop` (builds first). Installers: see docs/DECISIONS.md D-018.
const { app, BrowserWindow, Menu, protocol, net } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    backgroundColor: '#000000',
    title: 'The Ledger of Ostrel',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://game/index.html');

  // Smoke test (LEDGER_SMOKE=1): wait for the game to boot, report, quit.
  if (process.env.LEDGER_SMOKE) {
    const errors = [];
    win.webContents.on('console-message', (event) => {
      const level = event.level ?? 0;
      if (level === 'error' || level >= 3) errors.push(event.message);
    });
    setTimeout(async () => {
      const ok = await win.webContents.executeJavaScript("!!document.querySelector('canvas') && !document.getElementById('boot')");
      console.log(JSON.stringify({ booted: ok, errors }));
      app.exit(ok && errors.length === 0 ? 0 : 1);
    }, 9000);
  }
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
