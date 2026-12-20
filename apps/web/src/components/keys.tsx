/** A hotkey drawn as keycaps; reads as, for example, "Ctrl+D". */
export function Keys({ combo, className = "" }: { combo: string; className?: string }) {
  return (
    <kbd className={`whitespace-nowrap font-sans ${className}`}>
      {combo.split("+").map((key, index) => (
        <span key={key}>
          {index > 0 && <span className="text-muted">+</span>}
          <span className="inline-block rounded border border-b-4 border-gold/70 bg-surface px-[0.4em] leading-snug">
            {key}
          </span>
        </span>
      ))}
    </kbd>
  );
}
