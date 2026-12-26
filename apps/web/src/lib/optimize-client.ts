import { optimizeTree, type OptimizeInput, type OptimizeResult } from "@poe2/engine";

/** A search that can be cancelled. `result` is null if it was. */
export interface Search {
  result: Promise<OptimizeResult | null>;
  cancel(): void;
}
export type Optimize = (input: OptimizeInput) => Search;

/**
 * Runs the optimizer in a worker, so the map keeps working while it searches. Where there are no
 * workers (tests, very old browsers) it runs in place.
 */
export const optimizeInWorker: Optimize = (input) => {
  if (typeof Worker === "undefined") {
    let cancelled = false;
    return {
      result: Promise.resolve().then(() => (cancelled ? null : optimizeTree(input))),
      cancel: () => {
        cancelled = true;
      },
    };
  }
  const worker = new Worker(new URL("./optimize.worker.ts", import.meta.url), { type: "module" });
  let settle: (value: OptimizeResult | null) => void = () => {};
  const result = new Promise<OptimizeResult | null>((resolve, reject) => {
    settle = resolve;
    worker.onmessage = (event: MessageEvent<OptimizeResult>) => {
      resolve(event.data);
      worker.terminate();
    };
    worker.onmessageerror = () => {
      reject(new Error("The search result could not be read."));
      worker.terminate();
    };
    worker.onerror = (event) => {
      reject(new Error(event.message || "The search failed."));
      worker.terminate();
    };
  });
  worker.postMessage(input);
  return {
    result,
    cancel: () => {
      worker.terminate();
      settle(null);
    },
  };
};
