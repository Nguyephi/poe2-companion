import { afterEach, describe, expect, it, vi } from "vitest";
import { optimizeInWorker } from "./optimize-client";

const input = {
  nodes: [
    { id: 0, kind: "small", stats: [], links: [1], classStart: [0] },
    { id: 1, kind: "small", stats: ["10% increased Attack Speed"], links: [0] },
  ],
  roots: [0],
  classIndex: 0,
  ascendancy: null,
  objective: { "#% increased Attack Speed": 1 },
  budget: { main: 1, ascendancy: 0 },
};

afterEach(() => vi.unstubAllGlobals());

describe("optimizeInWorker", () => {
  it("runs in place where there are no workers", async () => {
    vi.stubGlobal("Worker", undefined);
    const result = await optimizeInWorker(input).result;
    expect(result?.allocated).toContain(1);
  });

  it("answers null when cancelled before it ran", async () => {
    vi.stubGlobal("Worker", undefined);
    const search = optimizeInWorker(input);
    search.cancel();
    expect(await search.result).toBeNull();
  });

  describe("with a worker", () => {
    class FakeWorker {
      static last: FakeWorker;
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onmessageerror: (() => void) | null = null;
      onerror: ((event: { message: string }) => void) | null = null;
      terminate = vi.fn();
      postMessage = vi.fn();
      constructor() {
        FakeWorker.last = this;
      }
    }

    it("sends the input, returns the answer and ends the worker", async () => {
      vi.stubGlobal("Worker", FakeWorker);
      const search = optimizeInWorker(input);
      expect(FakeWorker.last.postMessage).toHaveBeenCalledWith(input);
      FakeWorker.last.onmessage?.({
        data: { allocated: [0, 1], score: 1, main: 1, ascendancy: 0 },
      });
      expect((await search.result)?.score).toBe(1);
      expect(FakeWorker.last.terminate).toHaveBeenCalled();
    });

    it("rejects when the worker fails or its answer cannot be read", async () => {
      vi.stubGlobal("Worker", FakeWorker);
      const failed = optimizeInWorker(input);
      FakeWorker.last.onerror?.({ message: "boom" });
      await expect(failed.result).rejects.toThrow("boom");

      const unreadable = optimizeInWorker(input);
      FakeWorker.last.onmessageerror?.();
      await expect(unreadable.result).rejects.toThrow();
    });

    it("ends the worker and answers null when cancelled", async () => {
      vi.stubGlobal("Worker", FakeWorker);
      const search = optimizeInWorker(input);
      search.cancel();
      expect(await search.result).toBeNull();
      expect(FakeWorker.last.terminate).toHaveBeenCalled();
    });
  });
});
