// Desktop shell (Windows / Linux). Network requests for music go through the main process (no CORS).
const { app, BrowserWindow, ipcMain, shell, Menu, net, session } = require('electron');
const path = require('path');

const REPO = 'israelb014/ib-hero';
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 520,
    title: 'IB Hero', backgroundColor: '#0B0A0F', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'dist-app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); } });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
}

const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(archive\.org|ccmixter\.org|api\.github\.com)\//i;

ipcMain.handle('net-text', async (_e, url) => {
  if (typeof url !== 'string' || !ALLOWED.test(url)) throw new Error('blocked');
  const r = await net.fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
});

ipcMain.handle('net-binary', async (e, url, id) => {
  if (typeof url !== 'string' || !ALLOWED.test(url)) throw new Error('blocked');
  const r = await net.fetch(url);
  if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  const reader = r.body.getReader();
  const parts = [];
  let got = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    const now = Date.now();
    if (now - last > 100) { last = now; e.sender.send('net-progress', id, got, total); }
  }
  e.sender.send('net-progress', id, got, total || got);
  const out = Buffer.concat(parts.map((p) => Buffer.from(p)));
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
});

ipcMain.on('open-external', (_e, url) => { if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });

// ---- auto update (GitHub Releases, unsigned is fine) ----
let updater = null;
function setupUpdates() {
  if (!app.isPackaged) return;
  try {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('update-downloaded', (info) => win && win.webContents.send('update', 'downloaded', info.version));
    updater.on('error', (err) => console.warn('update error', err && err.message));
    setTimeout(() => updater.checkForUpdates().catch(() => undefined), 4000);
  } catch (e) { console.warn('no updater', e); }
}
ipcMain.on('install-update', () => { if (updater) updater.quitAndInstall(false, true); });

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    // microphone for real-guitar mode
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media' || perm === 'fullscreen'));
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media');
    createWindow();
    setupUpdates();
  });
  app.on('window-all-closed', () => app.quit());
}
void REPO;
