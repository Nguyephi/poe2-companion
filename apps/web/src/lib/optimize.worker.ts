import { optimizeTree, type OptimizeInput } from "@poe2/engine";

// The search runs here, off the page's thread.
addEventListener("message", (event: MessageEvent<OptimizeInput>) => {
  postMessage(optimizeTree(event.data));
});
