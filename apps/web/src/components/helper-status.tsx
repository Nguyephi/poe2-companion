/** Whether the desktop helper is reachable, announced to screen readers when it changes. */
export function HelperStatus({ connected }: { connected: boolean }) {
  return (
    <p role="status" className="flex items-center gap-2">
      <span
        aria-hidden
        className={`size-2.5 rounded-full ${connected ? "bg-green-500" : "border border-muted"}`}
      />
      {connected ? "Helper connected" : "Helper not running. Start it from the tray"}
    </p>
  );
}
