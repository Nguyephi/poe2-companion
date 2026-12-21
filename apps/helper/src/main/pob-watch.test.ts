import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PobBuild } from "./pob-builds";
import { DEBOUNCE_MS, RETRY_MS, watchPobBuilds, type PobWatchDeps } from "./pob-watch";

const FOLDER = "C:\\Docs\\Path of Building (PoE2)\\Builds";

const build = (name: string, savedAt = "2026-12-01T10:00:00.000Z", size = 100): PobBuild => ({
  name,
  savedAt,
  size,
  xml: `<PathOfBuilding2>${name}</PathOfBuilding2>`,
});

/** A fake fs.watch: folders in `missing` throw like a missing folder does. */
function fakeDeps(initial: PobBuild | null = null) {
  const missing = new Set<string>();
  const watchers: {
    folder: string;
    change: () => void;
    error: (error: unknown) => void;
    close: ReturnType<typeof vi.fn>;
  }[] = [];
  let current = initial;
  const deps = {
    watch: vi.fn((folder: string, change: () => void, error: (error: unknown) => void) => {
      if (missing.has(folder)) throw new Error(`ENOENT: no such file or directory '${folder}'`);
      const watcher = { folder, change, error, close: vi.fn() };
      watchers.push(watcher);
      return watcher;
    }),
    latestBuild: vi.fn(async () => current),
    log: vi.fn(),
  } satisfies PobWatchDeps;
  return {
    deps,
    missing,
    watchers,
    open: () => watchers.filter((w) => w.close.mock.calls.length === 0),
    save: (next: PobBuild | null) => (current = next),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("watchPobBuilds", () => {
  it("reads the latest build at start", async () => {
    const fake = fakeDeps(build("DupeJr"));
    const onBuild = vi.fn();

    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    expect(onBuild).toHaveBeenCalledExactlyOnceWith(build("DupeJr"));
    expect(fake.deps.watch).toHaveBeenCalledWith(
      FOLDER,
      expect.any(Function),
      expect.any(Function),
    );
    watcher.stop();
  });

  it("reports when no build is found", async () => {
    const fake = fakeDeps(null);
    const onBuild = vi.fn();

    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    expect(onBuild).toHaveBeenCalledExactlyOnceWith(null);
    watcher.stop();
  });

  it("debounces a burst of change events into one read", async () => {
    const fake = fakeDeps(build("A"));
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);
    fake.deps.latestBuild.mockClear();

    fake.save(build("A", "2026-12-02T10:00:00.000Z"));
    for (let i = 0; i < 5; i++) {
      fake.watchers[0]?.change();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(fake.deps.latestBuild).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(fake.deps.latestBuild).toHaveBeenCalledTimes(1);
    expect(onBuild).toHaveBeenLastCalledWith(build("A", "2026-12-02T10:00:00.000Z"));
    expect(onBuild).toHaveBeenCalledTimes(2);
    watcher.stop();
  });

  it("calls back only when the name, save time or size changes", async () => {
    const fake = fakeDeps(build("A"));
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);
    const change = async (next: PobBuild | null) => {
      fake.save(next);
      fake.watchers[0]?.change();
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    };

    await change(build("A"));
    await change(build("A", undefined, 101));
    await change(build("B", undefined, 101));
    await change(build("B", "2026-12-05T10:00:00.000Z", 101));
    await change(null);
    await change(null);

    expect(onBuild.mock.calls.map(([b]) => (b as PobBuild | null)?.size ?? null)).toEqual([
      100,
      101,
      101,
      101,
      null,
    ]);
    watcher.stop();
  });

  it("retries a missing folder every 30 s and logs it once", async () => {
    const fake = fakeDeps(build("A"));
    fake.missing.add(FOLDER);
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(fake.deps.watch).toHaveBeenCalledTimes(4);
    expect(fake.deps.log).toHaveBeenCalledTimes(1);
    expect(onBuild).not.toHaveBeenCalledWith(build("A"));

    fake.missing.delete(FOLDER);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(fake.open()).toHaveLength(1);
    expect(onBuild).toHaveBeenLastCalledWith(build("A"));
    watcher.stop();
  });

  it("logs a watcher error and restarts the watcher after 30 s", async () => {
    const fake = fakeDeps(build("A"));
    const watcher = watchPobBuilds(FOLDER, vi.fn(), fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    fake.watchers[0]?.error(new Error("EPERM"));

    expect(fake.watchers[0]?.close).toHaveBeenCalled();
    expect(fake.deps.log).toHaveBeenCalledWith(expect.stringContaining("EPERM"));
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
    expect(fake.open()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.open()).toHaveLength(1);
    watcher.stop();
  });

  it("moves to a new folder on restart", async () => {
    const fake = fakeDeps(build("A"));
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    fake.save(build("Elsewhere"));
    watcher.restart("E:\\Builds");
    await vi.advanceTimersByTimeAsync(0);

    expect(fake.watchers[0]?.close).toHaveBeenCalled();
    expect(fake.open().map((w) => w.folder)).toEqual(["E:\\Builds"]);
    expect(fake.deps.latestBuild).toHaveBeenLastCalledWith("E:\\Builds");
    expect(onBuild).toHaveBeenLastCalledWith(build("Elsewhere"));
    watcher.stop();
  });

  it("stops everything: no watcher, no timers, no late callbacks", async () => {
    const fake = fakeDeps(build("A"));
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);
    fake.save(build("B"));
    fake.watchers[0]?.change();

    watcher.stop();
    await vi.advanceTimersByTimeAsync(RETRY_MS * 2);

    expect(fake.open()).toHaveLength(0);
    expect(onBuild).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores a read that finishes after a restart", async () => {
    const fake = fakeDeps(null);
    let finishSlowRead: (b: PobBuild | null) => void = () => undefined;
    fake.deps.latestBuild.mockImplementationOnce(
      () => new Promise<PobBuild | null>((resolve) => (finishSlowRead = resolve)),
    );
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);

    fake.save(build("New"));
    watcher.restart("E:\\Builds");
    await vi.advanceTimersByTimeAsync(0);
    finishSlowRead(build("Stale"));
    await vi.advanceTimersByTimeAsync(0);

    expect(onBuild).toHaveBeenCalledExactlyOnceWith(build("New"));
    watcher.stop();
  });

  it("keeps going when a read throws", async () => {
    const fake = fakeDeps(build("A"));
    fake.deps.latestBuild.mockRejectedValueOnce(new Error("boom"));
    const onBuild = vi.fn();
    const watcher = watchPobBuilds(FOLDER, onBuild, fake.deps);
    await vi.advanceTimersByTimeAsync(0);

    fake.watchers[0]?.change();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(onBuild).toHaveBeenCalledExactlyOnceWith(build("A"));
    watcher.stop();
  });
});
