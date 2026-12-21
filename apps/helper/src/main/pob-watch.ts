/**
 * Watches PoB2's builds folder, read-only, and reports the most recently saved build whenever it
 * changes. Problems (PoB2 not installed, folder missing, watcher errors) are logged and retried
 * quietly; they never reach the user as errors.
 */
import { watch } from "node:fs";
import type { PobBuild } from "./pob-builds";

export const DEBOUNCE_MS = 500;
export const RETRY_MS = 30_000;

interface Closable {
  close(): void;
}

export interface PobWatchDeps {
  /** Starts watching; throws if the folder cannot be watched (for example, it does not exist). */
  watch(folder: string, onChange: () => void, onError: (error: unknown) => void): Closable;
  latestBuild(folder: string): Promise<PobBuild | null>;
  log(message: string): void;
}

export interface PobWatcher {
  /** Moves to another folder, such as after a settings change. */
  restart(folder: string): void;
  stop(): void;
}

/** fs.watch on the folder and its subfolders. It only watches; nothing is opened for writing. */
export const nodeWatch: PobWatchDeps["watch"] = (folder, onChange, onError) => {
  const watcher = watch(folder, { recursive: true, persistent: false }, () => onChange());
  watcher.on("error", onError);
  return watcher;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Calls `onBuild` with the latest build at start and whenever its name, save time or size changes;
 * with null when there is none.
 */
export function watchPobBuilds(
  initialFolder: string,
  onBuild: (build: PobBuild | null) => void,
  deps: PobWatchDeps,
): PobWatcher {
  let folder = initialFolder;
  let watcher: Closable | null = null;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  /** Bumped whenever the watcher closes, so events from a closed one are ignored. */
  let generation = 0;
  /** Only the newest read may report, so a slow, stale read cannot overwrite a newer one. */
  let readSeq = 0;
  let lastKey: string | undefined;
  let loggedMissing = false;
  let stopped = false;

  const report = (build: PobBuild | null) => {
    const key = build ? JSON.stringify([build.name, build.savedAt, build.size]) : "none";
    if (key === lastKey) return;
    lastKey = key;
    onBuild(build);
  };

  const read = () => {
    const seq = ++readSeq;
    deps.latestBuild(folder).then(
      (build) => {
        if (!stopped && seq === readSeq) report(build);
      },
      (error: unknown) => deps.log(`Reading PoB2 builds failed: ${errorText(error)}`),
    );
  };

  const close = () => {
    generation++;
    readSeq++;
    clearTimeout(debounce);
    clearTimeout(retry);
    debounce = retry = undefined;
    watcher?.close();
    watcher = null;
  };

  const startWatching = () => {
    retry = undefined;
    const gen = generation;
    const onChange = () => {
      if (gen !== generation) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = undefined;
        read();
      }, DEBOUNCE_MS);
    };
    const onError = (error: unknown) => {
      if (gen !== generation) return;
      deps.log(`PoB2 builds watcher failed: ${errorText(error)}. Restarting in 30 s.`);
      close();
      retry = setTimeout(startWatching, RETRY_MS);
    };
    try {
      watcher = deps.watch(folder, onChange, onError);
    } catch (error) {
      if (!loggedMissing) {
        loggedMissing = true;
        deps.log(`PoB2 builds folder unavailable (${errorText(error)}). Checking every 30 s.`);
      }
      report(null);
      retry = setTimeout(startWatching, RETRY_MS);
      return;
    }
    loggedMissing = false;
    read();
  };

  startWatching();
  return {
    restart(next) {
      if (stopped) return;
      close();
      folder = next;
      loggedMissing = false;
      startWatching();
    },
    stop() {
      stopped = true;
      close();
    },
  };
}
