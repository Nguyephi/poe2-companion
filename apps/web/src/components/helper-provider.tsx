"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { createCaptureStore, NO_CAPTURES, type Capture } from "@/lib/capture-store";
import { useCharacter } from "./character-provider";
import { useHelperFeed } from "@/lib/use-helper-feed";

interface Helper {
  connected: boolean;
  captures: readonly Capture[];
  /** The capture in the breakdown: the newest one, unless an earlier one was reopened. */
  shown: Capture | undefined;
  show(fingerprint: string): void;
}

const HelperContext = createContext<Helper | null>(null);

/**
 * Owns the one connection to the desktop helper and the captured items, so that they arrive on
 * any page. It sits in the app shell, which stays mounted while pages change.
 */
export function HelperProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(createCaptureStore);
  // Empty while prerendering: the server has no stored items.
  const captures = useSyncExternalStore(store.subscribe, store.get, () => NO_CAPTURES);
  const [shownId, show] = useState<string | null>(null);

  // Only updates what is on the page: it never takes focus or brings the tab forward.
  const { importBuild } = useCharacter();
  const connected = useHelperFeed((text) => {
    const capture = store.add(text);
    if (capture) show(capture.fingerprint);
  }, importBuild);

  const helper = useMemo(
    () => ({
      connected,
      captures,
      shown: captures.find((capture) => capture.fingerprint === shownId) ?? captures[0],
      show,
    }),
    [connected, captures, shownId],
  );

  return <HelperContext value={helper}>{children}</HelperContext>;
}

export function useHelper(): Helper {
  const helper = useContext(HelperContext);
  if (!helper) throw new Error("useHelper needs a HelperProvider");
  return helper;
}
