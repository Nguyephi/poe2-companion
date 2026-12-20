import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("settingsApi", {
  get: () => ipcRenderer.invoke("settings:get"),
  save: (settings: { hotkey: string; appUrl: string }) =>
    ipcRenderer.invoke("settings:save", settings),
});
