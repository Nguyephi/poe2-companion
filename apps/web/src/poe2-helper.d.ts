/** Provided by the desktop helper's preload script. Absent in a normal browser. */
interface Window {
  poe2Helper?: {
    /** Calls back with the text of each captured item. Returns a function that stops listening. */
    onItem(callback: (itemText: string) => void): () => void;
  };
}
