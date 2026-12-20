import { contextBridge, ipcRenderer } from "electron";

type Listener = (itemText: string) => void;

const listeners = new Set<Listener>();
let latest: string | undefined;

ipcRenderer.on("item", (_event, itemText: string) => {
  latest = itemText;
  listeners.forEach((listener) => listener(itemText));
});

// The only thing the web page can see of the helper.
contextBridge.exposeInMainWorld("poe2Helper", {
  onItem(callback: Listener) {
    listeners.add(callback);
    if (latest !== undefined) callback(latest);
    return () => {
      listeners.delete(callback);
    };
  },
});
