import type { Settings } from "../main/settings";

interface SettingsApi {
  get(): Promise<Settings>;
  save(settings: Settings): Promise<string | null>;
}

const api = (window as unknown as { settingsApi: SettingsApi }).settingsApi;
const form = document.querySelector("form");
const status = document.querySelector("[role=status]");
const field = (name: string) => form?.elements.namedItem(name) as HTMLInputElement;

void api.get().then((settings) => {
  field("hotkey").value = settings.hotkey;
  field("appUrl").value = settings.appUrl;
  field("port").value = String(settings.port);
  field("showOverlay").checked = settings.showOverlay;
});

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  const next: Settings = {
    hotkey: field("hotkey").value,
    appUrl: field("appUrl").value,
    port: Number(field("port").value),
    showOverlay: field("showOverlay").checked,
  };
  void api.save(next).then((error) => {
    if (status) status.textContent = error ?? "Saved.";
  });
});
