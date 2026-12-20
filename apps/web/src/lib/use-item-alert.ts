import { useEffect, useRef, useState } from "react";

const FLASH_MS = 500;
const FLASHES = 7;

function beep(context: AudioContext) {
  const tone = context.createOscillator();
  const volume = context.createGain();
  tone.frequency.value = 880;
  volume.gain.value = 0.08;
  tone.connect(volume).connect(context.destination);
  tone.start();
  tone.stop(context.currentTime + 0.15);
}

/** An optional short beep and title flash. Off until the user turns it on. */
export function useItemAlert() {
  const [enabled, setEnabled] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const flashing = useRef<{ timer: ReturnType<typeof setInterval>; title: string } | null>(null);

  function stopFlashing() {
    if (!flashing.current) return;
    clearInterval(flashing.current.timer);
    document.title = flashing.current.title;
    flashing.current = null;
  }

  // Leaving the page stops the flashing and releases the audio device.
  useEffect(
    () => () => {
      stopFlashing();
      audio.current?.close().catch(() => undefined);
      audio.current = null;
    },
    [],
  );

  return {
    enabled,
    setEnabled(on: boolean) {
      setEnabled(on);
      // Browsers only allow sound after a click, so set it up from the checkbox.
      if (on && typeof AudioContext !== "undefined") audio.current ??= new AudioContext();
      if (!on) stopFlashing();
    },
    alert(itemName: string) {
      if (!enabled) return;
      if (audio.current) beep(audio.current);
      stopFlashing();
      const title = document.title;
      const message = `New item: ${itemName}`;
      let count = 0;
      document.title = message;
      const timer = setInterval(() => {
        if (++count >= FLASHES) return stopFlashing();
        document.title = count % 2 ? title : message;
      }, FLASH_MS);
      flashing.current = { timer, title };
    },
  };
}
