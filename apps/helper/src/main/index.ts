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
import { sendCopyKeystroke } from "./copy-keystroke";
import { watchGameWindow } from "./game-window";
import { registerOnlyHotkey, restoreHotkey } from "./hotkey";
import { startItemServer, type ItemServer } from "./item-server";
import { readSettings, serializeSettings, validateSettings } from "./settings";
import type { Settings } from "./settings";

const settingsFile = () => join(app.getPath("userData"), "settings.json");

let settings: Settings;
let tray: Tray;
let settingsWindow: BrowserWindow | null = null;
let server: ItemServer | null = null;

const log = (message: string) => console.log(`[helper] ${message}`);
const notify = (title: string, content: string) => {
  log(`${title}: ${content}`);
  tray.displayBalloon({ title, content });
};

function loadSettings(): Settings {
  try {
    const loaded = readSettings(readFileSync(settingsFile(), "utf8"));
    // Rewrites a file from an older version in the current shape.
    writeFileSync(settingsFile(), serializeSettings(loaded));
    return loaded;
  } catch {
    return readSettings(null);
  }
}

/** (Re)starts the local server. Returns a message for the user if the port cannot be used. */
async function restartServer(): Promise<string | null> {
  await server?.close();
  server = null;
  try {
    server = await startItemServer(settings);
    return null;
  } catch {
    return `Port ${settings.port} cannot be used. Choose another in Settings.`;
  }
}

/** The only window the helper has. It opens from the tray and nowhere else. */
function openSettings() {
  if (settingsWindow) return settingsWindow.focus();
  settingsWindow = new BrowserWindow({
    width: 440,
    height: 420,
    title: "POE2 Companion settings",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/settings.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWindow.on("closed", () => (settingsWindow = null));
  settingsWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  settingsWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) void settingsWindow.loadURL(devServer);
  else void settingsWindow.loadFile(join(__dirname, "../renderer/index.html"));
}

/** Registers the capture hotkey. Returns a message for the user if Windows refuses it. */
const registerHotkey = (capture: () => void) =>
  registerOnlyHotkey(globalShortcut, settings.hotkey, capture);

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
    writeText: async (text) => clipboard.writeText(text),
    sendCopy: () => sendCopyKeystroke(uIOhook, UiohookKey),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => performance.now(),
    // The text goes too, so the web app can parse it with its own version of the parser.
    onItem: (text, item) => server?.broadcast({ type: "item", item, text }) ?? 0,
    log,
  });
  const onHotkey = () => {
    capture()
      .then((result) => {
        if (result !== "clipboard-unsafe") return;
        notify(
          "Item not captured",
          "Your clipboard holds something the helper cannot put back, such as copied files. Copy some text, then try again.",
        );
      })
      .catch((error: unknown) => console.error("[helper] Capture failed:", error));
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
    };
    const invalid = validateSettings(candidate);
    if (invalid) return invalid;

    const previous = settings;
    settings = candidate;
    const taken = registerHotkey(onHotkey);
    if (taken) {
      settings = previous;
      notify("Hotkey not registered", taken);
      restoreHotkey(globalShortcut, settings.hotkey, onHotkey, notify);
      return taken;
    }
    if (previous.port !== settings.port || previous.appUrl !== settings.appUrl) {
      const failed = await restartServer();
      if (failed) {
        settings = previous;
        restoreHotkey(globalShortcut, settings.hotkey, onHotkey, notify);
        const rollback = await restartServer();
        return rollback
          ? `${failed} The previous port ${previous.port} is unavailable too.`
          : failed;
      }
    }
    writeFileSync(settingsFile(), serializeSettings(settings));
    return null;
  });

  tray = new Tray(nativeImage.createFromPath(join(__dirname, "../../resources/tray.png")));
  tray.setToolTip("POE2 Companion helper");
  tray.on("double-click", openSettings);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Settings", click: openSettings },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );

  const taken = registerHotkey(onHotkey);
  if (taken) notify("Hotkey not registered", taken);
  const failed = await restartServer();
  if (failed) notify("Browser connection unavailable", failed);
  log(
    `ready. Capture hotkey: ${taken ? "not registered" : settings.hotkey}. Port: ${settings.port}`,
  );
}

if (app.requestSingleInstanceLock()) {
  // A tray app keeps running with no windows open.
  app.on("window-all-closed", () => undefined);
  void app.whenReady().then(start);
} else {
  log("already running. Quit it from the tray icon first.");
  app.quit();
}
