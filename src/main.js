const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, net, session, desktopCapturer, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

// Wallpaper perlu memutar analisis audio tanpa klik dulu
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// ---------- Config ----------
const DEFAULTS = {
  island: { enabled: true, autoExpandSeconds: 4, lyrics: true },
  bar: { enabled: true, leftText: 'Windows', height: 26, opacity: 0.55, use24h: true },
  dock: {
    enabled: true,
    iconSize: 52,
    magnification: 1.6,
    mergeTaskbar: true,
    transparentTaskbar: false,
    apps: []
  },
  wallpaper: {
    enabled: true,
    city: 'Batam',
    particles: 140,
    cursor: true,
    music: true,
    clock: true,
    weather: true,
    lyrics: true,
    image: '',
    dim: 0.35,
    colorMode: 'album',
    colors: ['#7c5cff', '#00beaa', '#ff5f8c'],
    particleSize: 1,
    speed: 1,
    lines: true,
    cursorStrength: 1,
    musicSensitivity: 1,
    spectrum: true,
    clockSize: 120,
    lyricsSize: 40,
    nowPlaying: true
  },
  startWithWindows: false
};

let configPath;
let config = DEFAULTS;
let firstRun = false;

function deepMerge(base, extra) {
  const out = { ...base };
  for (const k of Object.keys(extra || {})) {
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k])) {
      out[k] = deepMerge(base[k] || {}, extra[k]);
    } else {
      out[k] = extra[k];
    }
  }
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o));

function loadConfig() {
  configPath = path.join(app.getPath('userData'), 'config.json');
  firstRun = !fs.existsSync(configPath);
  try {
    config = deepMerge(clone(DEFAULTS), JSON.parse(fs.readFileSync(configPath, 'utf8')));
  } catch {
    config = clone(DEFAULTS);
  }
  saveConfig();
}

function saveConfig() {
  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch {}
}

// ---------- Windows ----------
let islandWin = null;
let barWin = null;
let tray = null;
let trayMenu = null;

const ISLAND_W = 460;
const ISLAND_H = 210;

function createIsland() {
  if (islandWin) return;
  const d = screen.getPrimaryDisplay();
  const x = Math.round(d.bounds.x + (d.bounds.width - ISLAND_W) / 2);
  islandWin = new BrowserWindow({
    x,
    y: d.bounds.y,
    width: ISLAND_W,
    height: ISLAND_H,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  islandWin.setAlwaysOnTop(true, 'screen-saver');
  islandWin.setIgnoreMouseEvents(true, { forward: true });
  islandWin.loadFile(path.join(__dirname, 'island', 'index.html'));
  islandWin.once('ready-to-show', () => islandWin.showInactive());
  islandWin.on('closed', () => (islandWin = null));
}

function createBar() {
  if (barWin) return;
  const d = screen.getPrimaryDisplay();
  barWin = new BrowserWindow({
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: config.bar.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  barWin.setAlwaysOnTop(true, 'floating');
  barWin.setIgnoreMouseEvents(true, { forward: true }); // tembus klik, kecuali di atas ikon bar
  barWin.loadFile(path.join(__dirname, 'bar', 'index.html'));
  barWin.once('ready-to-show', () => barWin.showInactive());
  barWin.on('closed', () => (barWin = null));
}

// ---------- Dock (gaya Mac, menyatu dengan taskbar) ----------
let dockWin = null;
const DOCK_H = 150; // ruang ekstra untuk efek membesar dan tooltip

function merged() {
  return config.dock.enabled && config.dock.mergeTaskbar;
}
function dockReserve() {
  return (config.dock.iconSize || 52) + 22;
}

function dockBounds() {
  const d = screen.getPrimaryDisplay();
  // Saat menyatu, taskbar asli disembunyikan, jadi dock menempel di dasar layar
  const area = merged() ? d.bounds : d.workArea;
  return { x: area.x, y: area.y + area.height - DOCK_H, width: area.width, height: DOCK_H };
}

function createDock() {
  if (dockWin) return;
  dockWin = new BrowserWindow({
    ...dockBounds(),
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  dockWin.setAlwaysOnTop(true, 'pop-up-menu');
  dockWin.setIgnoreMouseEvents(true, { forward: true });
  dockWin.loadFile(path.join(__dirname, 'dock', 'index.html'));
  dockWin.once('ready-to-show', () => {
    dockWin.showInactive();
    applyAppBar();
  });
  dockWin.webContents.on('did-finish-load', () => {
    lastDockSig = '';
    sendDockState();
  });
  dockWin.on('closed', () => {
    dockWin = null;
    winCmd('appbar-remove');
  });
}

function repositionDock() {
  if (dockWin && !dockWin.isDestroyed()) dockWin.setBounds(dockBounds());
}

// Sediakan ruang di bawah layar supaya jendela yang dimaksimalkan tidak tertutup dock
function applyAppBar() {
  if (!dockWin || dockWin.isDestroyed() || !merged()) {
    winCmd('appbar-remove');
    return;
  }
  const d = screen.getPrimaryDisplay();
  const h = dockReserve();
  const r = screen.dipToScreenRect(null, {
    x: d.bounds.x,
    y: d.bounds.y + d.bounds.height - h,
    width: d.bounds.width,
    height: h
  });
  const hwnd = hwndOf(dockWin);
  winCmd(`appbar ${hwnd} ${r.x} ${r.y} ${r.x + r.width} ${r.y + r.height}`);
}

function detectDefaultApps() {
  const env = process.env;
  const win = env.SystemRoot || 'C:\\Windows';
  const pf = env.ProgramFiles || 'C:\\Program Files';
  const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = env.LOCALAPPDATA || '';
  const roaming = env.APPDATA || '';
  const candidates = [
    { name: 'File Explorer', path: path.join(win, 'explorer.exe') },
    { name: 'Microsoft Edge', path: path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
    { name: 'Google Chrome', path: path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe') },
    { name: 'Google Chrome', path: path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') },
    { name: 'Spotify', path: path.join(roaming, 'Spotify', 'Spotify.exe') },
    { name: 'Visual Studio Code', path: path.join(local, 'Programs', 'Microsoft VS Code', 'Code.exe') },
    { name: 'Notepad', path: path.join(win, 'System32', 'notepad.exe') },
    { name: 'Terminal', path: path.join(win, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') }
  ];
  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.name) || !fs.existsSync(c.path)) return false;
    seen.add(c.name);
    return true;
  });
}

// ---------- Jendela yang sedang terbuka ----------
let winProc = null;
let winBuf = '';
let openWindows = [];
let dockItems = [];
let lastDockSig = '';
const iconCache = new Map();

function startWindowWatcher() {
  winProc = spawn(
    'powershell.exe',
    [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath('windows.ps1'), '-SelfPid', String(process.pid)
    ],
    { windowsHide: true }
  );
  winProc.stdout.setEncoding('utf8');
  winProc.stdout.on('data', (chunk) => {
    winBuf += chunk;
    let idx;
    while ((idx = winBuf.indexOf('\n')) >= 0) {
      const line = winBuf.slice(0, idx).replace(/^\ufeff/, '').trim();
      winBuf = winBuf.slice(idx + 1);
      if (!line) continue;
      try {
        const m = JSON.parse(line);
        if (m.click) {
          wallpaperClick(m.click);
          continue;
        }
        openWindows = m.windows || [];
        sendDockState();
        updateWallpaperPause();
      } catch {}
    }
  });
  winProc.on('exit', () => {
    winProc = null;
    if (!app.isQuitting) {
      setTimeout(() => {
        startWindowWatcher();
        applyTaskbar();
        applyAppBar();
      }, 3000);
    }
  });
  winProc.on('error', () => {});
}

function winCmd(line) {
  if (winProc && winProc.stdin.writable) winProc.stdin.write(line + '\n');
}

function nameFromPath(p) {
  const b = path.basename(p || '', path.extname(p || ''));
  return b ? b.charAt(0).toUpperCase() + b.slice(1) : 'Aplikasi';
}

async function iconFor(p) {
  if (!p) return '';
  const k = p.toLowerCase();
  if (iconCache.has(k)) return iconCache.get(k);
  let data = '';
  try {
    data = (await app.getFileIcon(p, { size: 'large' })).toDataURL();
  } catch {}
  iconCache.set(k, data);
  return data;
}

async function buildDockItems() {
  const groups = new Map();
  for (const w of openWindows) {
    // App dari Microsoft Store berjalan di dalam ApplicationFrameHost, jadi dipisah per judul jendela
    const store = !w.p || /applicationframehost\.exe$/i.test(w.p);
    const key = store ? 'win:' + w.t : w.p.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, { key, path: store ? '' : w.p, iconPath: w.p, name: store ? w.t : nameFromPath(w.p), windows: [] });
    }
    groups.get(key).windows.push(w);
  }
  const items = [];
  for (const a of config.dock.apps) {
    const key = a.path.toLowerCase();
    const g = groups.get(key);
    groups.delete(key);
    items.push({ key, name: a.name, path: a.path, iconPath: a.path, pinned: true, windows: g ? g.windows : [] });
  }
  for (const g of groups.values()) items.push({ ...g, pinned: false });
  for (const it of items) it.icon = await iconFor(it.iconPath);
  return items;
}

let building = false;
async function sendDockState() {
  if (!dockWin || dockWin.isDestroyed() || building) return;
  building = true;
  try {
    dockItems = await buildDockItems();
    const state = dockItems.map((it) => ({
      key: it.key,
      name: it.name,
      icon: it.icon,
      pinned: it.pinned,
      count: it.windows.length,
      active: it.windows.some((w) => w.fg)
    }));
    const sig = JSON.stringify(state.map(({ icon, ...rest }) => rest));
    if (sig !== lastDockSig) {
      lastDockSig = sig;
      dockWin.webContents.send('dock-state', state);
    }
  } finally {
    building = false;
  }
}

ipcMain.on('dock-click', (_e, key) => {
  const it = dockItems.find((x) => x.key === key);
  if (!it) return;
  const ws = it.windows;
  if (!ws.length) {
    if (it.path) require('electron').shell.openPath(it.path);
    return;
  }
  const fg = ws.findIndex((w) => w.fg);
  // Beberapa jendela dan salah satunya aktif: pindah ke jendela berikutnya
  const target = ws.length > 1 && fg >= 0 ? ws[(fg + 1) % ws.length] : ws[0];
  winCmd(`activate ${target.h}`);
});

ipcMain.on('dock-menu', (_e, key) => {
  const it = dockItems.find((x) => x.key === key);
  if (!it || !dockWin) return;
  const tpl = [];
  for (const w of it.windows) {
    tpl.push({ label: w.t.length > 60 ? w.t.slice(0, 57) + '…' : w.t, click: () => winCmd(`activate ${w.h}`) });
  }
  if (it.windows.length) tpl.push({ type: 'separator' });
  if (it.path) {
    tpl.push({ label: 'Buka jendela baru', click: () => require('electron').shell.openPath(it.path) });
    tpl.push({
      label: it.pinned ? 'Lepas dari dock' : 'Sematkan di dock',
      click: () => {
        if (it.pinned) config.dock.apps = config.dock.apps.filter((a) => a.path.toLowerCase() !== it.key);
        else config.dock.apps.push({ name: it.name, path: it.path });
        saveConfig();
        lastDockSig = '';
        sendDockState();
      }
    });
  }
  if (it.windows.length) {
    tpl.push({
      label: it.windows.length > 1 ? 'Tutup semua jendela' : 'Tutup jendela',
      click: () => it.windows.forEach((w) => winCmd(`close ${w.h}`))
    });
  }
  Menu.buildFromTemplate(tpl).popup({ window: dockWin });
});

// Menu aplikasi (sama dengan menu tray), dibuka dari klik kanan tombol Start atau logo bar.
// Perlu karena ikon tray ikut tersembunyi saat taskbar digabung.
ipcMain.on('app-menu', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (trayMenu && win) trayMenu.popup({ window: win });
});

// Tombol pintas: Start, Quick Settings (Win+A), Notifikasi (Win+N)
const SHORTCUTS = { start: '91', quick: '91 65', notif: '91 78' };
ipcMain.on('shortcut', (_e, name) => {
  if (SHORTCUTS[name]) winCmd(`keys ${SHORTCUTS[name]}`);
});

// ---------- Taskbar Windows ----------
let tbLoop = null;
let taskbarHidden = false;

function runTaskbar(mode) {
  const script = scriptPath('taskbar.ps1');
  const loop = mode === 'transparent';
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Mode', mode],
    // Perintah sekali jalan dibuat terpisah supaya tetap selesai walau app sudah keluar
    { windowsHide: true, detached: !loop, stdio: 'ignore' }
  );
  child.on('error', () => {});
  if (!loop) child.unref();
  return child;
}

function applyTaskbar() {
  if (merged()) {
    if (tbLoop) {
      tbLoop.kill();
      tbLoop = null;
    }
    winCmd('hidetaskbar 1');
    taskbarHidden = true;
  } else {
    if (taskbarHidden) {
      winCmd('hidetaskbar 0');
      taskbarHidden = false;
    }
    if (config.dock.transparentTaskbar && !tbLoop) {
      tbLoop = runTaskbar('transparent');
      tbLoop.on('exit', () => (tbLoop = null));
    } else if (!config.dock.transparentTaskbar && tbLoop) {
      tbLoop.kill();
      tbLoop = null;
      runTaskbar('restore');
    }
  }
  applyAppBar();
  setTimeout(repositionDock, 800);
}

// Salin skrip PowerShell ke folder data, supaya tetap bisa dibaca saat app sudah jadi .exe
function scriptPath(name) {
  const src = path.join(__dirname, '..', 'scripts', name);
  const dst = path.join(app.getPath('userData'), name);
  try {
    fs.writeFileSync(dst, '\ufeff' + fs.readFileSync(src, 'utf8'));
    return dst;
  } catch {
    return src;
  }
}

// File darurat: klik dua kali untuk memunculkan taskbar lagi kalau app tertutup tidak normal
function writeRescueFile() {
  const ps = scriptPath('taskbar.ps1');
  const cmd = path.join(app.getPath('userData'), 'pulihkan-taskbar.cmd');
  try {
    fs.writeFileSync(
      cmd,
      `@echo off\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File "${ps}" -Mode show\r\necho Taskbar sudah dipulihkan.\r\npause\r\n`
    );
  } catch {}
  return cmd;
}

// ---------- Wallpaper interaktif (di belakang ikon desktop) ----------
let wallWin = null;
let wallClosing = false;
let wallPaused = false;
let lastCursor = '';
let weather = null;
let geo = null;

function hwndOf(win) {
  const buf = win.getNativeWindowHandle();
  return buf.length >= 8 ? buf.readBigUInt64LE(0).toString() : String(buf.readUInt32LE(0));
}

function createWallpaper() {
  if (wallWin) return;
  const d = screen.getPrimaryDisplay();
  wallWin = new BrowserWindow({
    ...d.bounds,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    backgroundColor: '#07070d',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      backgroundThrottling: false
    }
  });
  wallWin.loadFile(path.join(__dirname, 'wallpaper', 'index.html'));
  wallWin.once('ready-to-show', () => {
    wallWin.showInactive();
    winCmd(`wallpaper ${hwndOf(wallWin)}`);
  });
  wallWin.webContents.on('did-finish-load', () => {
    // userGesture = true supaya tangkapan audio sistem diizinkan
    wallWin.webContents.executeJavaScript('window.__startAudio && window.__startAudio()', true).catch(() => {});
    sendWeather();
    wallWin.webContents.send('wall-pause', wallPaused);
  });
  wallWin.on('closed', () => {
    wallWin = null;
    const intended = wallClosing;
    wallClosing = false;
    // Kalau Explorer dimulai ulang, jendela wallpaper ikut tertutup: buat lagi
    if (!intended && config.wallpaper.enabled && !app.isQuitting) setTimeout(createWallpaper, 3000);
  });
}

function destroyWallpaper() {
  if (!wallWin) return;
  wallClosing = true;
  winCmd('wallpaper-off');
  wallWin.close();
}

function wallSend(channel, data) {
  if (wallWin && !wallWin.isDestroyed()) wallWin.webContents.send(channel, data);
}

// Hemat tenaga: hentikan animasi kalau desktop tertutup jendela yang dimaksimalkan
function updateWallpaperPause() {
  const covered = openWindows.some((w) => w.cov && !w.min);
  if (covered !== wallPaused) {
    wallPaused = covered;
    wallSend('wall-pause', covered);
  }
}

function wallpaperClick([x, y]) {
  if (!wallWin || !config.wallpaper.cursor) return;
  const p = screen.screenToDipPoint({ x, y });
  const b = screen.getPrimaryDisplay().bounds;
  wallSend('wall-click', { x: p.x - b.x, y: p.y - b.y });
}

function startCursorFeed() {
  setInterval(() => {
    if (!wallWin || wallPaused || !config.wallpaper.cursor) return;
    const p = screen.getCursorScreenPoint();
    const b = screen.getPrimaryDisplay().bounds;
    const k = `${p.x},${p.y}`;
    if (k === lastCursor) return;
    lastCursor = k;
    wallSend('wall-cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 33);
}

// Cuaca dari Open-Meteo (gratis, tanpa API key)
async function fetchWeather() {
  if (!config.wallpaper.weather) return;
  try {
    const city = config.wallpaper.city || 'Jakarta';
    if (!geo || geo.q !== city) {
      const g = await getJson(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id`
      );
      const r = g && g.results && g.results[0];
      if (!r) return;
      geo = { q: city, lat: r.latitude, lon: r.longitude, name: r.name };
    }
    const w = await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`
    );
    if (!w || !w.current) return;
    weather = {
      temp: Math.round(w.current.temperature_2m),
      code: w.current.weather_code,
      day: !!w.current.is_day,
      city: geo.name
    };
    sendWeather();
  } catch {}
}
function sendWeather() {
  if (weather) wallSend('weather', weather);
}

ipcMain.handle('wall-image', () => {
  const f = config.wallpaper.image;
  if (!f) return '';
  try {
    const buf = fs.readFileSync(f);
    const ext = path.extname(f).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
});

// ---------- Jendela Pengaturan ----------
let settingsWin = null;

function openSettings() {
  if (settingsWin) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 880,
    height: 680,
    minWidth: 720,
    minHeight: 520,
    title: 'Pengaturan Lunar Island',
    backgroundColor: '#1c1c1e',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  settingsWin.loadFile(path.join(__dirname, 'settings', 'index.html'));
  settingsWin.on('closed', () => (settingsWin = null));
}

// Daftar pengaturan yang boleh diubah, beserta batas nilainya
const SCHEMA = {
  'island.enabled': { t: 'bool' },
  'island.lyrics': { t: 'bool' },
  'island.autoExpandSeconds': { t: 'num', min: 0, max: 10 },
  'bar.enabled': { t: 'bool' },
  'bar.leftText': { t: 'str', max: 30 },
  'bar.height': { t: 'num', min: 20, max: 40 },
  'bar.opacity': { t: 'num', min: 0, max: 1 },
  'bar.use24h': { t: 'bool' },
  'dock.enabled': { t: 'bool' },
  'dock.mergeTaskbar': { t: 'bool' },
  'dock.transparentTaskbar': { t: 'bool' },
  'dock.iconSize': { t: 'num', min: 32, max: 88 },
  'dock.magnification': { t: 'num', min: 1, max: 2.4 },
  'dock.apps': { t: 'apps' },
  'wallpaper.enabled': { t: 'bool' },
  'wallpaper.image': { t: 'str', max: 1000 },
  'wallpaper.dim': { t: 'num', min: 0, max: 0.9 },
  'wallpaper.colorMode': { t: 'enum', v: ['album', 'fixed'] },
  'wallpaper.colors': { t: 'colors' },
  'wallpaper.particles': { t: 'num', min: 20, max: 400 },
  'wallpaper.particleSize': { t: 'num', min: 0.4, max: 3 },
  'wallpaper.speed': { t: 'num', min: 0.2, max: 3 },
  'wallpaper.lines': { t: 'bool' },
  'wallpaper.cursor': { t: 'bool' },
  'wallpaper.cursorStrength': { t: 'num', min: 0.2, max: 3 },
  'wallpaper.music': { t: 'bool' },
  'wallpaper.musicSensitivity': { t: 'num', min: 0.3, max: 3 },
  'wallpaper.spectrum': { t: 'bool' },
  'wallpaper.clock': { t: 'bool' },
  'wallpaper.clockSize': { t: 'num', min: 48, max: 200 },
  'wallpaper.weather': { t: 'bool' },
  'wallpaper.city': { t: 'str', max: 60 },
  'wallpaper.nowPlaying': { t: 'bool' },
  'wallpaper.lyrics': { t: 'bool' },
  'wallpaper.lyricsSize': { t: 'num', min: 20, max: 72 },
  startWithWindows: { t: 'bool' }
};

function cleanValue(spec, v) {
  switch (spec.t) {
    case 'bool':
      return typeof v === 'boolean' ? v : undefined;
    case 'num': {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(spec.max, Math.max(spec.min, n)) : undefined;
    }
    case 'str':
      return typeof v === 'string' ? v.slice(0, spec.max) : undefined;
    case 'enum':
      return spec.v.includes(v) ? v : undefined;
    case 'colors':
      return Array.isArray(v) && v.length === 3 && v.every((c) => /^#[0-9a-f]{6}$/i.test(c)) ? v : undefined;
    case 'apps':
      if (!Array.isArray(v)) return undefined;
      return v
        .filter((a) => a && typeof a.name === 'string' && typeof a.path === 'string' && a.path)
        .slice(0, 40)
        .map((a) => ({ name: a.name.slice(0, 60) || nameFromPath(a.path), path: a.path }));
  }
  return undefined;
}

function getKey(key) {
  return key.split('.').reduce((o, k) => (o ? o[k] : undefined), config);
}
function setKey(key, v) {
  const parts = key.split('.');
  let o = config;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = v;
}

const timers = {};
function later(name, fn, ms) {
  clearTimeout(timers[name]);
  timers[name] = setTimeout(fn, ms);
}

function recreateBar() {
  if (barWin && !barWin.isDestroyed()) {
    barWin.once('closed', () => config.bar.enabled && createBar());
    barWin.close();
  } else if (config.bar.enabled) {
    createBar();
  }
}

// Terapkan satu perubahan langsung, tanpa perlu membuka ulang aplikasi
function applyChange(key) {
  const [section, field] = key.split('.');
  if (section === 'island') {
    if (field === 'enabled') config.island.enabled ? createIsland() : destroy(islandWin);
    else if (islandWin && !islandWin.isDestroyed()) islandWin.webContents.send('config-changed', config);
  } else if (section === 'bar') {
    if (field === 'enabled' && !config.bar.enabled) destroy(barWin);
    else later('bar', recreateBar, 250);
  } else if (section === 'dock') {
    if (field === 'enabled') {
      config.dock.enabled ? createDock() : destroy(dockWin);
      applyTaskbar();
    } else if (field === 'mergeTaskbar' || field === 'transparentTaskbar') {
      applyTaskbar();
    } else if (field === 'apps') {
      lastDockSig = '';
      sendDockState();
    } else {
      later('dock', () => {
        if (dockWin && !dockWin.isDestroyed()) dockWin.webContents.reload();
        applyAppBar();
      }, 250);
    }
  } else if (section === 'wallpaper') {
    if (field === 'enabled') {
      config.wallpaper.enabled ? createWallpaper() : destroyWallpaper();
    } else {
      wallSend('wall-config', config.wallpaper);
      if (field === 'city') {
        geo = null;
        later('weather', fetchWeather, 800);
      }
      if (field === 'weather' && config.wallpaper.weather) fetchWeather();
    }
  } else if (key === 'startWithWindows') {
    app.setLoginItemSettings({ openAtLogin: config.startWithWindows });
  }
}

ipcMain.handle('set-config', (_e, key, value) => {
  const spec = SCHEMA[key];
  if (!spec) return config;
  const v = cleanValue(spec, value);
  if (v === undefined) return config;
  if (JSON.stringify(getKey(key)) === JSON.stringify(v)) return config;
  setKey(key, v);
  later('save', saveConfig, 300);
  applyChange(key);
  later('tray', refreshTrayMenu, 300);
  return config;
});

ipcMain.handle('reset-section', (_e, section) => {
  if (!['island', 'bar', 'dock', 'wallpaper'].includes(section)) return config;
  const keep = section === 'dock' ? config.dock.apps : null;
  config[section] = clone(DEFAULTS[section]);
  if (keep) config.dock.apps = keep;
  saveConfig();
  for (const key of Object.keys(SCHEMA)) if (key.startsWith(section + '.')) applyChange(key);
  refreshTrayMenu();
  return config;
});

ipcMain.handle('pick-image', async () => {
  const r = await dialog.showOpenDialog(settingsWin, {
    title: 'Pilih gambar latar',
    properties: ['openFile'],
    filters: [{ name: 'Gambar', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
  });
  return r.canceled ? '' : r.filePaths[0];
});

ipcMain.handle('pick-app', async () => {
  const r = await dialog.showOpenDialog(settingsWin, {
    title: 'Pilih aplikasi (.exe)',
    properties: ['openFile'],
    filters: [{ name: 'Aplikasi', extensions: ['exe'] }]
  });
  if (r.canceled) return null;
  const p = r.filePaths[0];
  return { name: nameFromPath(p), path: p };
});

ipcMain.handle('app-icon', (_e, p) => (typeof p === 'string' ? iconFor(p) : ''));

function destroy(win) {
  if (win && !win.isDestroyed()) win.close();
}

// ---------- Tray ----------
function buildTray() {
  const icon = nativeImage
    .createFromPath(path.join(__dirname, '..', 'assets', 'icon.png'))
    .resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('Lunar Island');
  tray.on('double-click', openSettings);
  refreshTrayMenu();
}

function refreshTrayMenu() {
  const menu = Menu.buildFromTemplate([
    { label: 'Pengaturan…', click: openSettings },
    { type: 'separator' },
    {
      label: 'Dynamic Island',
      type: 'checkbox',
      checked: config.island.enabled,
      click: (i) => {
        config.island.enabled = i.checked;
        saveConfig();
        i.checked ? createIsland() : destroy(islandWin);
      }
    },
    {
      label: 'Bar atas (gaya Mac)',
      type: 'checkbox',
      checked: config.bar.enabled,
      click: (i) => {
        config.bar.enabled = i.checked;
        saveConfig();
        i.checked ? createBar() : destroy(barWin);
      }
    },
    {
      label: 'Wallpaper interaktif',
      type: 'checkbox',
      checked: config.wallpaper.enabled,
      click: (i) => {
        config.wallpaper.enabled = i.checked;
        saveConfig();
        i.checked ? createWallpaper() : destroyWallpaper();
      }
    },
    {
      label: 'Dock bawah (gaya Mac)',
      type: 'checkbox',
      checked: config.dock.enabled,
      click: (i) => {
        config.dock.enabled = i.checked;
        saveConfig();
        i.checked ? createDock() : destroy(dockWin);
        applyTaskbar();
      }
    },
    {
      label: 'Gabungkan dock dengan taskbar Windows',
      type: 'checkbox',
      checked: config.dock.mergeTaskbar,
      click: (i) => {
        config.dock.mergeTaskbar = i.checked;
        saveConfig();
        applyTaskbar();
        refreshTrayMenu();
      }
    },
    {
      label: 'Taskbar Windows transparan',
      type: 'checkbox',
      enabled: !merged(),
      checked: config.dock.transparentTaskbar,
      click: (i) => {
        config.dock.transparentTaskbar = i.checked;
        saveConfig();
        applyTaskbar();
      }
    },
    {
      label: 'Pulihkan taskbar Windows',
      click: () => {
        config.dock.mergeTaskbar = false;
        config.dock.transparentTaskbar = false;
        saveConfig();
        applyTaskbar();
        runTaskbar('show');
        refreshTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: 'Jalankan saat Windows menyala',
      type: 'checkbox',
      checked: config.startWithWindows,
      click: (i) => {
        config.startWithWindows = i.checked;
        saveConfig();
        app.setLoginItemSettings({ openAtLogin: i.checked });
      }
    },
    { type: 'separator' },
    {
      label: 'Buka file pengaturan (lanjutan)',
      click: () => require('electron').shell.openPath(configPath)
    },
    { label: 'Keluar', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
  trayMenu = menu;
}

// ---------- Media (lagu yang sedang diputar) ----------
let psProc = null;
let psScriptPath = null;
let psBuffer = '';
let lastTrackKey = '';
let lastThumb = '';
let lastThumbData = '';

function startMediaWatcher() {
  psScriptPath = scriptPath('media.ps1');

  psProc = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath],
    { windowsHide: true }
  );

  psProc.stdout.setEncoding('utf8');
  psProc.stdout.on('data', (chunk) => {
    psBuffer += chunk;
    let idx;
    while ((idx = psBuffer.indexOf('\n')) >= 0) {
      const line = psBuffer.slice(0, idx).replace(/^﻿/, '').trim();
      psBuffer = psBuffer.slice(idx + 1);
      if (line) handleMediaLine(line);
    }
  });
  psProc.on('exit', () => {
    psProc = null;
    if (!app.isQuitting) setTimeout(startMediaWatcher, 3000);
  });
  psProc.on('error', () => {});
}

function thumbToDataUrl(file) {
  if (!file) return '';
  if (file === lastThumb) return lastThumbData;
  try {
    const buf = fs.readFileSync(file);
    let mime = 'image/jpeg';
    if (buf[0] === 0x89 && buf[1] === 0x50) mime = 'image/png';
    else if (buf[0] === 0x42 && buf[1] === 0x4d) mime = 'image/bmp';
    lastThumb = file;
    lastThumbData = `data:${mime};base64,${buf.toString('base64')}`;
    return lastThumbData;
  } catch {
    return '';
  }
}

function handleMediaLine(line) {
  let m;
  try {
    m = JSON.parse(line);
  } catch {
    return;
  }
  if (m.status === 'error') {
    console.error('Media watcher error:', m.message);
  }
  const payload = { ...m, thumbData: thumbToDataUrl(m.thumb) };
  if (islandWin && !islandWin.isDestroyed()) islandWin.webContents.send('media', payload);
  wallSend('media', payload);

  if (m.status === 'playing' || m.status === 'paused') {
    const key = `${m.title}|${m.artist}`;
    if (key !== lastTrackKey) {
      lastTrackKey = key;
      if (config.island.lyrics) fetchLyrics(key, m);
    }
  } else {
    lastTrackKey = '';
  }
}

// ---------- Lirik (lrclib.net, gratis tanpa API key) ----------
function cleanTitle(t) {
  return (t || '')
    .replace(/\s*[\(\[].*?[\)\]]/g, '')
    .replace(/\s*-\s*(Remaster.*|Live.*|Single Version.*)$/i, '')
    .trim();
}
function cleanArtist(a) {
  return (a || '').replace(/\s*-\s*Topic$/i, '').split(/[,&]/)[0].trim();
}

function parseLrc(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const txt = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const s of stamps) out.push({ t: Number(s[1]) * 60 + Number(s[2]), text: txt });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function getJson(url) {
  const res = await net.fetch(url, { headers: { 'User-Agent': 'LunarIsland/0.1' } });
  if (!res.ok) return null;
  return res.json();
}

async function fetchLyrics(key, m) {
  const send = (lines, plain) => {
    if (islandWin && !islandWin.isDestroyed()) {
      islandWin.webContents.send('lyrics', { key, lines, plain: plain || '' });
    }
    wallSend('lyrics', { key, lines, plain: plain || '' });
  };
  try {
    const title = cleanTitle(m.title);
    const artist = cleanArtist(m.artist);
    const qs = new URLSearchParams({ track_name: title, artist_name: artist });
    if (m.dur > 0) qs.set('duration', String(Math.round(m.dur)));

    let data = await getJson(`https://lrclib.net/api/get?${qs}`);
    if (!data || (!data.syncedLyrics && !data.plainLyrics)) {
      const list = await getJson(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`
      );
      if (Array.isArray(list)) {
        data = list.find((x) => x.syncedLyrics) || list.find((x) => x.plainLyrics) || null;
      }
    }
    if (!data) return send([], '');
    if (data.syncedLyrics) return send(parseLrc(data.syncedLyrics), '');
    return send([], data.plainLyrics || '');
  } catch {
    send([], '');
  }
}

// ---------- IPC ----------
function runControl(cmd) {
  if (!['toggle', 'next', 'prev'].includes(cmd) || !psScriptPath) return;
  spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath, '-Cmd', cmd],
    { windowsHide: true }
  );
}

ipcMain.on('control', (_e, cmd) => runControl(cmd));
ipcMain.on('hover', (e, over) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || win.isDestroyed()) return;
  if (over) win.setIgnoreMouseEvents(false);
  else win.setIgnoreMouseEvents(true, { forward: true });
});
ipcMain.handle('config', () => config);

// ---------- App lifecycle ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // Membuka aplikasi lagi saat sudah berjalan = buka Pengaturan
  app.on('second-instance', () => openSettings());
  app.whenReady().then(() => {
    loadConfig();
    buildTray();
    if (config.island.enabled) createIsland();
    if (config.bar.enabled) createBar();
    if (!config.dock.apps.length) {
      config.dock.apps = detectDefaultApps();
      saveConfig();
    }
    writeRescueFile();
    startWindowWatcher();

    // Izinkan wallpaper membaca audio sistem (untuk efek ikut irama musik)
    session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((src) => cb({ video: src[0], audio: 'loopback' }))
        .catch(() => cb({}));
    });
    if (config.wallpaper.enabled) createWallpaper();
    startCursorFeed();
    if (firstRun) openSettings(); // pertama kali dibuka: tampilkan Pengaturan
    fetchWeather();
    setInterval(fetchWeather, 30 * 60 * 1000);
    if (config.dock.enabled) createDock();
    applyTaskbar();
    screen.on('display-metrics-changed', () => {
      repositionDock();
      applyAppBar();
    });
    startMediaWatcher();
  });
}

app.on('window-all-closed', (e) => e.preventDefault()); // tetap hidup di tray
app.on('before-quit', () => {
  app.isQuitting = true;
  if (psProc) psProc.kill();
  // Kembalikan taskbar Windows seperti semula saat keluar
  if (winProc) winProc.stdin.end(); // skrip jendela memulihkan taskbar saat tahu app tertutup
  if (tbLoop) {
    tbLoop.kill();
    runTaskbar('restore');
  }
  if (taskbarHidden) runTaskbar('show');
});
