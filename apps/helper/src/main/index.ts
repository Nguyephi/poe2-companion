import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  session,
  Tray,
} from "electron";
import { uIOhook, UiohookKey } from "uiohook-napi";
import { createCapture } from "./capture";
import { snapshotClipboard } from "./clipboard";
import { watchGameWindow } from "./game-window";
import { startItemServer, type ItemServer } from "./item-server";
import { isAllowedUrl, OVERLAY_HOTKEY, readSettings, validateSettings } from "./settings";
import type { Settings } from "./settings";

const settingsFile = () => join(app.getPath("userData"), "settings.json");
const preload = (name: string) => join(__dirname, `../preload/${name}.js`);

let settings: Settings;
let tray: Tray;
let overlay: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let overlayFailed = false;
let lastItem: string | null = null;
let server: ItemServer | null = null;

function loadSettings(): Settings {
  try {
    return readSettings(readFileSync(settingsFile(), "utf8"));
  } catch {
    return readSettings(null);
  }
}

function sendItem() {
  const contents = overlay?.webContents;
  if (lastItem && contents && isAllowedUrl(contents.getURL(), settings.appUrl)) {
    contents.send("item", lastItem);
  }
}

function loadOverlayPage() {
  overlayFailed = false;
  overlay?.loadURL(new URL("/item", settings.appUrl).href).catch(() => {
    overlayFailed = true;
  });
}

function createOverlay() {
  overlay?.destroy();
  overlay = new BrowserWindow({
    width: 460,
    height: 700,
    frame: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload: preload("overlay"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  overlay.setAlwaysOnTop(true, "screen-saver");

  // The overlay only ever shows the companion app.
  const guard = (event: { preventDefault(): void }, url: string) => {
    if (!isAllowedUrl(url, settings.appUrl)) event.preventDefault();
  };
  overlay.webContents.on("will-navigate", guard);
  overlay.webContents.on("will-redirect", guard);
  overlay.webContents.on("will-frame-navigate", (event) => guard(event, event.url));
  overlay.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  overlay.webContents.on("did-finish-load", sendItem);
  overlay.on("closed", () => (overlay = null));
  loadOverlayPage();
}

/** (Re)starts the local server. Returns a message for the user if the port cannot be used. */
async function restartServer(): Promise<string | null> {
  await server?.close();
  server = null;
  try {
    server = await startItemServer(settings);
    return null;
  } catch {
    return `Port ${settings.port} cannot be used. Choose another.`;
  }
}

/** Creates or removes the overlay to match the setting, and updates the tray menu. */
function applyOverlaySetting() {
  if (settings.showOverlay) createOverlay();
  else {
    overlay?.destroy();
    overlay = null;
  }
  tray.setContextMenu(
    Menu.buildFromTemplate([
      ...(settings.showOverlay ? [{ label: "Show overlay", click: showOverlay }] : []),
      { label: "Settings", click: openSettings },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
}

function showOverlay() {
  if (!settings.showOverlay) return;
  if (!overlay) createOverlay();
  else if (overlayFailed) loadOverlayPage();
  // Show without taking focus away from the game.
  overlay?.showInactive();
}

function toggleOverlay() {
  if (overlay?.isVisible()) overlay.hide();
  else showOverlay();
}

function openSettings() {
  if (settingsWindow) return settingsWindow.focus();
  settingsWindow = new BrowserWindow({
    width: 440,
    height: 480,
    title: "POE2 Companion settings",
    autoHideMenuBar: true,
    webPreferences: {
      preload: preload("settings"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWindow.on("closed", () => (settingsWindow = null));
  settingsWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) void settingsWindow.loadURL(devServer);
  else void settingsWindow.loadFile(join(__dirname, "../renderer/index.html"));
}

/** Registers the hotkeys (the overlay one only when the overlay is on). Returns a message if another program already holds one. */
function registerHotkeys(capture: () => void): string | null {
  globalShortcut.unregisterAll();
  const failed = [
    [settings.hotkey, capture],
    ...(settings.showOverlay ? [[OVERLAY_HOTKEY, toggleOverlay]] : []),
  ].filter(([key, action]) => !globalShortcut.register(key as string, action as () => void));
  return failed.length ? `Already in use: ${failed.map(([key]) => key).join(", ")}` : null;
}

async function start() {
  settings = loadSettings();
  const gameWindow = watchGameWindow();
  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    gameWindow.stop();
    void server?.close();
  });

  const capture = createCapture({
    isGameFocused: () => gameWindow.isGameFocused(),
    readText: () => clipboard.readText(),
    snapshot: snapshotClipboard,
    sendCopy: () => uIOhook.keyTap(UiohookKey.C, [UiohookKey.Ctrl, UiohookKey.Alt]),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => performance.now(),
    onItem: (text, item) => {
      // The text goes too, so the web app can parse it with its own version of the parser.
      server?.broadcast({ type: "item", item, text });
      lastItem = text;
      sendItem();
    },
  });
  const onHotkey = () => {
    capture()
      .then((result) => {
        if (result !== "clipboard-unsafe") return;
        tray.displayBalloon({
          title: "Item not captured",
          content:
            "Your clipboard holds something the helper cannot put back, such as copied files. Copy some text, then try again.",
        });
      })
      .catch((error: unknown) => console.error("Capture failed:", error));
  };

  session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) =>
    allow(false),
  );

  ipcMain.handle("settings:get", (event) =>
    event.sender === settingsWindow?.webContents ? settings : null,
  );
  ipcMain.handle("settings:save", async (event, next: Settings) => {
    if (event.sender !== settingsWindow?.webContents) return "Not allowed.";
    const candidate: Settings = {
      hotkey: String(next.hotkey).trim(),
      appUrl: String(next.appUrl).trim(),
      port: Number(next.port),
      showOverlay: next.showOverlay === true,
    };
    const invalid = validateSettings(candidate);
    if (invalid) return invalid;

    const previous = settings;
    settings = candidate;
    const taken = registerHotkeys(onHotkey);
    if (taken) {
      settings = previous;
      registerHotkeys(onHotkey);
      return taken;
    }
    if (previous.port !== settings.port || previous.appUrl !== settings.appUrl) {
      const failed = await restartServer();
      if (failed) {
        settings = previous;
        registerHotkeys(onHotkey);
        const rollback = await restartServer();
        return rollback
          ? `${failed} The previous port ${previous.port} is unavailable too.`
          : failed;
      }
    }
    writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
    if (previous.showOverlay !== settings.showOverlay || previous.appUrl !== settings.appUrl) {
      applyOverlaySetting();
    }
    return null;
  });

  tray = new Tray(nativeImage.createFromPath(join(__dirname, "../../resources/tray.png")));
  tray.setToolTip("POE2 Companion helper");
  tray.on("double-click", openSettings);
  applyOverlaySetting();

  const taken = registerHotkeys(onHotkey);
  const failed = await restartServer();
  if (taken || failed) openSettings();
}

if (app.requestSingleInstanceLock()) {
  // A tray app keeps running with no windows open.
  app.on("window-all-closed", () => undefined);
  void app.whenReady().then(start);
} else {
  app.quit();
}
